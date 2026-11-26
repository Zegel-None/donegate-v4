// 任务查询切词、多路种子文件打分与 token 估算内核（L1 无头内核，<= 350 行）
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { walk } from '../../skill/fs-walk.mjs';
import { openCbmGraphHandle } from './cockpit-cbm.mjs';
import { CK_SKIP_DIRS } from './cockpit-cache.mjs';

const RANK_SRC_EXT_RE = /\.(?:mjs|cjs|js|ts|tsx|jsx|mts|py|go|rs)$/i;
const RANK_EXCLUDE_RE = /(?:^|\/)(?:tests?|__tests__|归档|参考|设计|证据|node_modules|\.git|\.donegate|\.stryker-tmp|reports|coverage)(?:\/|$)|-fixtures\.mjs$|(?:^|\/)fixtures-[^/]+\.mjs$|\.(?:test|spec)\.[^/]+$/i;
const RANK_STOP_WORDS = new Set(['the', 'a', 'to', 'of', 'and', 'for', 'in', 'fix', 'feat', 'add', 'update']);
const SEED_TERMS_MAP = new WeakMap();
const HEADER_CACHE = new Map();

export function isRankSourceFile(relPath) {
  const norm = String(relPath || '').replace(/\\/g, '/').replace(/^\.\//, '');
  return Boolean(norm) && RANK_SRC_EXT_RE.test(norm) && !RANK_EXCLUDE_RE.test(norm);
}

export function estimateTokens(text) {
  return Math.ceil(String(text || '').length / 3);
}

export function getSeedMatchedTerms(seeds, file) {
  if (!seeds || typeof seeds !== 'object') return [];
  const rec = SEED_TERMS_MAP.get(seeds);
  return rec ? (rec.get(file) || []) : [];
}

function pushTermWeight(termMap, term, weight) {
  const prev = termMap.get(term);
  if (prev === undefined || weight > prev) termMap.set(term, weight);
}

export function tokenizeRankQuery(query) {
  const raw = String(query || '');
  const termMap = new Map();
  for (const m of raw.matchAll(/[\u4e00-\u9fff]+/g)) {
    const run = m[0];
    pushTermWeight(termMap, run, 1.0);
    if (run.length >= 4) {
      for (let i = 0; i <= run.length - 2; i++) {
        pushTermWeight(termMap, run.slice(i, i + 2), 0.25);
      }
    }
  }
  const ascii = raw
    .replace(/[\u4e00-\u9fff]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  for (const part of ascii.split(/[^A-Za-z0-9]+/)) {
    const low = part.toLowerCase();
    if (low.length > 2 && !RANK_STOP_WORDS.has(low)) {
      pushTermWeight(termMap, low, 1.0);
    }
  }
  return [...termMap.entries()].map(([term, weight]) => ({ term, weight }));
}

function readFileHeaderComment(absPath) {
  let mtimeMs = 0;
  try {
    mtimeMs = statSync(absPath).mtimeMs;
  } catch {
    return '';
  }
  const cached = HEADER_CACHE.get(absPath);
  if (cached && cached.mtimeMs === mtimeMs) return cached.text;
  let text = '';
  try {
    const lines = readFileSync(absPath, 'utf8').split(/\r?\n/).slice(0, 8);
    const out = [];
    for (const line of lines) {
      const t = line.trim();
      if (t.startsWith('#!')) continue;
      if (t.startsWith('//') || t.startsWith('#')) {
        out.push(t.replace(/^(?:\/\/+|#+)\s*/, ''));
        if (out.length >= 5) break;
      } else if (out.length > 0 || t !== '') {
        break;
      }
    }
    text = out.join(' ').toLowerCase();
  } catch {
    text = '';
  }
  HEADER_CACHE.set(absPath, { mtimeMs, text });
  return text;
}

function collectRankCandidateFiles(projectRoot, handle, opts) {
  if (Array.isArray(opts.files)) {
    return opts.files.map((f) => String(f).replace(/\\/g, '/')).filter(isRankSourceFile);
  }
  if (handle) {
    const rows = handle.db.prepare(
      "SELECT DISTINCT file_path FROM nodes WHERE project = ? AND label = 'File' AND file_path != '' ORDER BY file_path ASC"
    ).all(handle.project);
    return rows.map((r) => String(r.file_path).replace(/\\/g, '/')).filter(isRankSourceFile);
  }
  if (!projectRoot || !existsSync(projectRoot)) return [];
  const out = [];
  for (const abs of walk(projectRoot, { skipDirs: CK_SKIP_DIRS }).files) {
    const rel = relative(projectRoot, abs).split(sep).join('/');
    if (isRankSourceFile(rel)) out.push(rel);
  }
  return out.sort();
}

function resolveHeaderText(projectRoot, file, fileHeaders) {
  if (fileHeaders instanceof Map && fileHeaders.has(file)) {
    return String(fileHeaders.get(file) || '').toLowerCase();
  }
  if (fileHeaders && typeof fileHeaders === 'object' && Object.hasOwn(fileHeaders, file)) {
    return String(fileHeaders[file] || '').toLowerCase();
  }
  return projectRoot ? readFileHeaderComment(join(projectRoot, file)) : '';
}

function queryFtsFileRanks(handle, term, fileSet) {
  const ranks = new Map();
  if (!handle) return ranks;
  const ftsTerm = `"${term.replace(/"/g, '')}"`;
  let rows = [];
  try {
    rows = handle.db.prepare(
      "SELECT n.file_path FROM nodes_fts f JOIN nodes n ON n.id = f.rowid WHERE nodes_fts MATCH ? AND n.project = ? AND n.label != 'Section' AND n.file_path != '' ORDER BY bm25(nodes_fts) ASC LIMIT 200"
    ).all(ftsTerm, handle.project);
  } catch {
    return ranks;
  }
  let idx = 0;
  for (const r of rows) {
    const norm = String(r.file_path || '').replace(/\\/g, '/');
    if (!fileSet.has(norm) || ranks.has(norm)) continue;
    ranks.set(norm, 1 / (1 + idx));
    idx++;
  }
  return ranks;
}

function collectSingleTermHits(metaList, ftsRanks, term) {
  const hits = [];
  for (const m of metaList) {
    let s = ftsRanks.get(m.file) || 0;
    if (m.header.includes(term)) s += 1.5;
    if (m.lowerPath.includes(term)) s += 2.0;
    if (s > 0) hits.push({ file: m.file, s });
  }
  return hits;
}

function normalizeSeedScores(rawScore, matchedTerms) {
  const out = new Map();
  let sum = 0;
  for (const [file, base] of rawScore) {
    const nTerms = (matchedTerms.get(file) || []).length || 1;
    const boosted = base * (nTerms ** 1.5);
    out.set(file, boosted);
    sum += boosted;
  }
  if (sum <= 0) return new Map();
  for (const [file, val] of out) out.set(file, val / sum);
  SEED_TERMS_MAP.set(out, matchedTerms);
  return out;
}

export function scoreSeeds(projectRoot, query, opts = {}) {
  const terms = tokenizeRankQuery(query);
  if (terms.length === 0) return new Map();
  const handle = opts.handle !== undefined ? opts.handle : openCbmGraphHandle(projectRoot);
  const files = collectRankCandidateFiles(projectRoot, handle, opts);
  const totalFiles = files.length;
  if (totalFiles === 0) return new Map();

  const fileSet = new Set(files);
  const metaList = files.map((file) => ({
    file,
    lowerPath: file.toLowerCase(),
    header: resolveHeaderText(projectRoot, file, opts.fileHeaders)
  }));
  const rawScore = new Map();
  const matchedTerms = new Map();

  for (const { term, weight } of terms) {
    const ftsRanks = queryFtsFileRanks(handle, term, fileSet);
    const hits = collectSingleTermHits(metaList, ftsRanks, term);
    if (hits.length === 0) continue;
    const idf = Math.log(1 + totalFiles / (1 + hits.length));
    for (const h of hits) {
      rawScore.set(h.file, (rawScore.get(h.file) || 0) + h.s * idf * weight);
      const list = matchedTerms.get(h.file) || [];
      list.push(term);
      matchedTerms.set(h.file, list);
    }
  }
  return normalizeSeedScores(rawScore, matchedTerms);
}

export function parseBudgetOption(raw) {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (raw === true || raw === false || String(raw).trim() === '') {
    return { ok: false, stderr: `参数错误：--budget 必须为正整数（收到 ${String(raw)}）。` };
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    return { ok: false, stderr: `参数错误：--budget 必须为正整数（收到 ${String(raw)}）。` };
  }
  return { ok: true, value: n };
}

function splitBudgetSections(raw) {
  let sections = raw.split(/(?=\n(?:## |=== ))/);
  if (sections.length === 1) sections = raw.split(/(?=\n\d+\. )/);
  return sections;
}

function formatSectionTag(sec, idx) {
  const firstLine = String(sec || '').trim().split('\n')[0] || '';
  if (idx === 0 && !/^(?:#|===|\d+\.)/.test(firstLine)) return '§导言';
  const clean = firstLine.replace(/^[#=\s]+/, '').replace(/[=\s]+$/, '').replace(/\s+/g, ' ').trim();
  if (!clean) return `§${idx}`;
  const capped = clean.length > 24 ? `${clean.slice(0, 23)}…` : clean;
  return `§${capped}`;
}

function buildOmitLine(labels, hint, count, useShort = false) {
  if (useShort || labels.length === 0) return `已省略：共 ${count} 段 | 展开命令：${hint}`;
  return `已省略：${labels.join('、')} | 展开命令：${hint}`;
}

function packOverflowSection(prefix, overSec, overIdx, laterSecs, budget, hint) {
  const overLines = String(overSec || '').replace(/^\n+/, '').trimEnd().split('\n');
  const laterTags = laterSecs.map((s, j) => formatSectionTag(s, overIdx + 1 + j));
  const baseTag = formatSectionTag(overSec, overIdx);
  const packed = [];
  for (let i = 0; i < overLines.length; i++) {
    const rem = overLines.length - (i + 1);
    const overTag = rem > 0 ? `${baseTag}(余${rem}行)` : baseTag;
    const tags = rem > 0 ? [overTag, ...laterTags] : laterTags;
    const omitLine = buildOmitLine(tags, hint, tags.length);
    const cand = `${(prefix + [...packed, overLines[i]].join('\n')).trimEnd()}\n\n${omitLine}`;
    if (estimateTokens(cand) <= budget) packed.push(overLines[i]);
    else break;
  }
  if (packed.length === 0) return null;
  const rem = overLines.length - packed.length;
  const tags = [...(rem > 0 ? [`${baseTag}(余${rem}行)`] : []), ...laterTags];
  const body = (prefix + packed.join('\n')).trimEnd();
  return `${body}\n\n${buildOmitLine(tags, hint, tags.length)}`;
}

function selectBudgetPrefixSections(sections, budget, hint) {
  const kept = [];
  for (let i = 0; i < sections.length; i++) {
    const rem = sections.slice(i + 1);
    const tags = rem.map((s, j) => formatSectionTag(s, i + 1 + j));
    const body = [...kept, sections[i]].join('').trimEnd();
    const cand = rem.length > 0 ? `${body}\n\n${buildOmitLine(tags, hint, rem.length)}` : body;
    if (estimateTokens(cand) <= budget) kept.push(sections[i]);
    else break;
  }
  return kept;
}

function renderOmissionFallback(kept, sections, budget, hint) {
  const rem = sections.slice(kept.length);
  const tags = rem.map((s, j) => formatSectionTag(s, kept.length + j));
  const body = kept.join('').trimEnd();
  const fullNotice = buildOmitLine(tags, hint, rem.length);
  const out = body ? `${body}\n\n${fullNotice}` : fullNotice;
  if (estimateTokens(out) <= budget) return out;
  const shortNotice = buildOmitLine(tags, hint, rem.length, true);
  return body ? `${body}\n\n${shortNotice}` : shortNotice;
}

export function applyBudget(text, budget, expandHint = '去掉 --budget 查看完整视图') {
  const raw = String(text || '').replace(/\r\n/g, '\n').trimEnd();
  if (!(typeof budget === 'number' && Number.isFinite(budget) && budget > 0) || estimateTokens(raw) <= budget) {
    return raw;
  }
  const hint = String(expandHint || '').trim() || '去掉 --budget 查看完整视图';
  const sections = splitBudgetSections(raw);
  const kept = selectBudgetPrefixSections(sections, budget, hint);
  const needLinePack = kept.length === 0
    || (kept.length === 1 && sections.length > 1 && estimateTokens(sections[0]) <= Math.floor(budget * 0.35));
  if (needLinePack) {
    const prefix = kept.length > 0 ? `${kept.join('').trimEnd()}\n\n` : '';
    const packedOut = packOverflowSection(prefix, sections[kept.length], kept.length, sections.slice(kept.length + 1), budget, hint);
    if (packedOut !== null) return packedOut;
  }
  return renderOmissionFallback(kept, sections, budget, hint);
}

export function appendViewCostFooter(text) {
  const body = String(text || '').replace(/\r\n/g, '\n').trimEnd();
  let n = estimateTokens(body);
  for (let i = 0; i < 3; i++) {
    const out = `${body}\n— 本视图约 ${n} tok —`;
    const next = estimateTokens(out);
    if (next === n) return out;
    n = next;
  }
  return `${body}\n— 本视图约 ${n} tok —`;
}

export function formatViewWithBudget(text, { budget = null, expandHint = '' } = {}) {
  const body = String(text || '').replace(/\r\n/g, '\n').trimEnd();
  if (!(typeof budget === 'number' && Number.isFinite(budget) && budget > 0)) {
    return appendViewCostFooter(body);
  }
  const full = appendViewCostFooter(body);
  if (estimateTokens(full) <= budget) return full;
  const reserve = budget > 25 ? 10 : 0;
  let clipped = applyBudget(body, Math.max(1, budget - reserve), expandHint);
  let out = appendViewCostFooter(clipped);
  if (estimateTokens(out) > budget && budget > reserve) {
    const over = estimateTokens(out) - budget;
    clipped = applyBudget(body, Math.max(1, budget - reserve - over - 2), expandHint);
    out = appendViewCostFooter(clipped);
  }
  return out;
}

export function finalizeCliTextView(rawText, budgetValue, expandHint = '') {
  const stdout = formatViewWithBudget(rawText, { budget: budgetValue, expandHint });
  if (typeof budgetValue === 'number' && Number.isFinite(budgetValue) && budgetValue > 0) {
    const actualTok = estimateTokens(stdout);
    if (actualTok > budgetValue) {
      return {
        ok: false,
        exitCode: 3,
        stderr: `参数错误：--budget ${budgetValue} 过小，无法容纳最小省略提示与成本尾行（至少约 ${actualTok} tok）。`
      };
    }
  }
  return { ok: true, stdout };
}
