#!/usr/bin/env node
// 驾驶舱导航评测基准（gate-tooling, L6）：基于 Git 提交历史、手写隐藏依赖题与多语言 AST 符号集合召回评测 grep / fts / locate。
// 用法：node tools/cockpit-nav-eval.mjs [--k 10] [--json] [--out <file>] [--only grep,fts,locate] [--symbol-cases <file>]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CK_SKIP_DIRS, openCbmGraphHandle, queryCbmFileExports } from '../runner/core/index.mjs';
import { cmdLocate, extractStacktraceAnchors } from '../runner/cockpit/cockpit-locate.mjs';
import { walk } from '../skill/fs-walk.mjs';

const CNE_PROD_RE = /^(?:runner|skill|tools)\/.*\.mjs$/i;
const CNE_EXCLUDE_RE = /(?:^|\/)(?:tests?|__tests__)(?:\/|$)|-fixtures\.mjs$/i;
const CNE_PREFIX_RE = /^[a-zA-Z]+(?:\([^)]+\))?!?:\s*/;

function cneIsProdMjs(relPath) {
  const norm = String(relPath || '').replace(/\\/g, '/').replace(/^\.\//, '');
  return CNE_PROD_RE.test(norm) && !CNE_EXCLUDE_RE.test(norm);
}

function cneTokenizeQuery(query, splitCamel = false) {
  const raw = String(query || '');
  const src = splitCamel ? raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2') : raw;
  const tokens = new Set();
  for (const m of src.matchAll(/[A-Za-z0-9_]{3,}|[\u4e00-\u9fff]+/g)) {
    tokens.add(/[\u4e00-\u9fff]/.test(m[0]) ? m[0] : m[0].toLowerCase());
  }
  return [...tokens];
}

function cneCollectProdFiles(root) {
  const out = [];
  for (const dir of ['runner', 'skill', 'tools']) {
    const absDir = join(root, dir);
    if (!existsSync(absDir)) continue;
    for (const abs of walk(absDir, { skipDirs: CK_SKIP_DIRS }).files) {
      const rel = relative(root, abs).split(sep).join('/');
      if (cneIsProdMjs(rel)) out.push({ abs, rel });
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function cneParseGitCommits(stdout) {
  const commits = [];
  let cur = null;
  for (const rawLine of String(stdout || '').split(/\r?\n/)) {
    if (rawLine.startsWith('__COMMIT__')) {
      const tab = rawLine.indexOf('\t');
      const sha = rawLine.slice(10, tab > 0 ? tab : undefined).trim();
      const subject = tab > 0 ? rawLine.slice(tab + 1).trim() : '';
      cur = { sha, subject, files: [] };
      commits.push(cur);
    } else if (cur && rawLine.trim()) {
      cur.files.push(rawLine.trim().replace(/\\/g, '/'));
    }
  }
  return commits;
}

function cneCommitToQuestion(commit, root, seen) {
  const prod = [...new Set(commit.files.filter(cneIsProdMjs))];
  if (prod.length < 1 || prod.length > 3) return null;
  const gold = prod.filter((f) => existsSync(join(root, f)));
  if (gold.length === 0) return null;
  const query = commit.subject.replace(CNE_PREFIX_RE, '').trim();
  if (!query || seen.has(query)) return null;
  seen.add(query);
  return { sha: commit.sha, subject: commit.subject, query, gold };
}

export function buildGitDataset(root, { maxCommits = 400, maxQuestions = 150, save = true } = {}) {
  const r = spawnSync('git', ['-C', root, 'log', '--no-merges', '--name-only', '--format=__COMMIT__%H%x09%s', '-n', String(maxCommits)], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  if (r.status !== 0 || !r.stdout) return [];
  const seen = new Set();
  const items = [];
  for (const c of cneParseGitCommits(r.stdout)) {
    const q = cneCommitToQuestion(c, root, seen);
    if (q) items.push(q);
    if (items.length >= maxQuestions) break;
  }
  if (save) {
    try {
      const outPath = join(root, '.donegate', 'nav-eval', 'dataset.json');
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), count: items.length, items }, null, 2) + '\n', 'utf8');
    } catch (err) { void err; }
  }
  return items;
}

function cneScanFileTokens(abs, rel, tokens) {
  let raw = '';
  try { raw = readFileSync(abs, 'utf8'); } catch (err) { void err; return null; }
  const matched = new Set();
  const lines = [];
  let totalHits = 0;
  const rows = raw.split(/\r?\n/);
  for (let i = 0; i < rows.length; i++) {
    const low = rows[i].toLowerCase();
    const hitTerms = tokens.filter((t) => low.includes(t));
    if (hitTerms.length === 0) continue;
    for (const t of hitTerms) matched.add(t);
    totalHits++;
    if (lines.length < 5) lines.push(`${rel}:${i + 1}: ${rows[i].trim().slice(0, 120)}`);
  }
  return matched.size > 0 ? { rel, distinct: matched.size, totalHits, lines } : null;
}

export function retrieveGrep(root, query, k = 10, meta = null) {
  const tokens = cneTokenizeQuery(query, false);
  if (tokens.length === 0) {
    if (meta) meta.outputChars = 0;
    return [];
  }
  const scored = [];
  for (const { abs, rel } of cneCollectProdFiles(root)) {
    const hit = cneScanFileTokens(abs, rel, tokens);
    if (hit) scored.push(hit);
  }
  scored.sort((a, b) => (b.distinct - a.distinct) || (b.totalHits - a.totalHits) || a.rel.localeCompare(b.rel));
  const top = scored.slice(0, k);
  if (meta) meta.outputChars = top.flatMap((x) => x.lines).join('\n').length;
  return top.map((x) => x.rel);
}

function cneQueryFtsRows(db, project, words, op) {
  const expr = words.map((w) => `"${w.replace(/"/g, '')}"`).join(` ${op} `);
  const sql = "SELECT n.file_path, n.label, n.name, n.start_line, n.end_line, bm25(nodes_fts) AS score FROM nodes_fts f JOIN nodes n ON n.id = f.rowid WHERE nodes_fts MATCH ? AND n.project = ? AND n.label != 'Section' AND n.file_path != '' ORDER BY bm25(nodes_fts) ASC LIMIT 200";
  try {
    return db.prepare(sql).all(expr, project).filter((r) => cneIsProdMjs(r.file_path));
  } catch (err) { void err; return []; }
}

export function retrieveFts(root, query, k = 10, meta = null) {
  const handle = openCbmGraphHandle(root);
  const words = cneTokenizeQuery(query, true);
  if (!handle || words.length === 0) {
    if (meta) meta.outputChars = 0;
    return [];
  }
  let rows = cneQueryFtsRows(handle.db, handle.project, words, 'AND');
  if (rows.length === 0 && words.length > 1) rows = cneQueryFtsRows(handle.db, handle.project, words, 'OR');
  const byFile = new Map();
  for (const r of rows) {
    const file = String(r.file_path).replace(/\\/g, '/');
    const entry = byFile.get(file) || { file, score: r.score, lines: [] };
    if (r.score < entry.score) entry.score = r.score;
    if (entry.lines.length < 5) entry.lines.push(`${file}:${r.start_line}-${r.end_line} [${r.label}] ${r.name}`);
    byFile.set(file, entry);
  }
  const top = [...byFile.values()].sort((a, b) => (a.score - b.score) || a.file.localeCompare(b.file)).slice(0, k);
  if (meta) meta.outputChars = top.flatMap((x) => x.lines).join('\n').length;
  return top.map((x) => x.file);
}

export function retrieveLocate(root, query, k = 10, meta = null) {
  const res = cmdLocate(root, { query, k, json: true });
  if (!res?.stdout) {
    if (meta) meta.outputChars = 0;
    return [];
  }
  try {
    const parsed = JSON.parse(res.stdout);
    if (meta) meta.outputChars = Math.max(0, Number(parsed.tokens || 0) * 3);
    return Array.isArray(parsed.results) ? parsed.results.map((r) => r.file).slice(0, k) : [];
  } catch (err) {
    void err;
    if (meta) meta.outputChars = 0;
    return [];
  }
}

function cnePickGold(item, gold, idx) {
  if (Array.isArray(gold) && Array.isArray(gold[idx])) return gold[idx];
  if (Array.isArray(gold)) return gold;
  return Array.isArray(item.gold) ? item.gold : [];
}

function cneMakePair(rec, g) {
  return { retrieved: rec.retrieved ?? [], gold: g, outputChars: rec.outputChars ?? 0, ms: rec.ms ?? 0 };
}

function cneNormalizePairs(results, gold) {
  if (!Array.isArray(results)) {
    const rec = results || {};
    return [cneMakePair(rec, gold ?? rec.gold ?? [])];
  }
  if (results.length === 0) return [];
  if (typeof results[0] === 'string') return [cneMakePair({ retrieved: results }, Array.isArray(gold) ? gold : [])];
  return results.map((item, idx) => {
    const rec = Array.isArray(item) ? { retrieved: item } : (item || {});
    return cneMakePair(rec, cnePickGold(rec, gold, idx));
  });
}

export function scoreRun(results, gold) {
  const pairs = cneNormalizePairs(results, gold);
  const n = pairs.length;
  if (n === 0) return { count: 0, recallAt1: 0, recallAt5: 0, recallAt10: 0, mrr: 0, avgTokens: 0, avgMs: 0 };
  let r1 = 0, r5 = 0, r10 = 0, mrrSum = 0, tokSum = 0, msSum = 0;
  for (const p of pairs) {
    const goldSet = new Set(p.gold);
    const hitIdx = p.retrieved.findIndex((f) => goldSet.has(f));
    if (hitIdx >= 0) {
      if (hitIdx < 1) r1++;
      if (hitIdx < 5) r5++;
      if (hitIdx < 10) r10++;
      mrrSum += 1 / (hitIdx + 1);
    }
    tokSum += Math.ceil((p.outputChars || 0) / 3);
    msSum += p.ms || 0;
  }
  return { count: n, recallAt1: r1 / n, recallAt5: r5 / n, recallAt10: r10 / n, mrr: mrrSum / n, avgTokens: tokSum / n, avgMs: msSum / n };
}

function cneNormalizeSymbolKey(entry) {
  if (entry && typeof entry === 'object') {
    const file = String(entry.file || entry.filePath || '').replace(/\\/g, '/').replace(/^\.\//, '').trim();
    const sym = String(entry.symbol || entry.qualifiedName || entry.name || '').trim();
    return file && sym ? `${file}::${sym}` : (sym || file);
  }
  const raw = String(entry || '').replace(/\\/g, '/').replace(/^\.\//, '').trim();
  if (!raw) return '';
  const sepIdx = raw.includes('::') ? raw.indexOf('::') : raw.indexOf('#');
  if (sepIdx > 0) {
    const sepLen = raw[sepIdx] === ':' ? 2 : 1;
    return `${raw.slice(0, sepIdx).trim()}::${raw.slice(sepIdx + sepLen).trim()}`;
  }
  return raw;
}

function cneDedupeTopSymbols(list, k) {
  const limit = Math.max(0, Number.isFinite(Number(k)) ? Math.trunc(Number(k)) : 10);
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    if (out.length >= limit) break;
    const norm = cneNormalizeSymbolKey(item);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
  }
  return out;
}

export function computeSymbolRecallAtK(predictedSymbols, goldSymbols, k = 10) {
  const goldList = [...new Set((Array.isArray(goldSymbols) ? goldSymbols : []).map(cneNormalizeSymbolKey).filter(Boolean))];
  if (goldList.length === 0) return 0;
  const topK = cneDedupeTopSymbols(predictedSymbols, k);
  let hits = 0;
  for (const gold of goldList) {
    const goldBare = gold.includes('::') ? null : gold;
    const matched = topK.some((pred) => pred === gold || (goldBare !== null && pred.split('::').pop() === goldBare));
    if (matched) hits++;
  }
  return Math.min(1, hits / goldList.length);
}

function cneInferSymbolLang(item) {
  const explicit = String(item?.language || item?.lang || '').trim().toLowerCase();
  if (explicit === 'py') return 'python';
  if (explicit) return explicit;
  const sample = cneNormalizeSymbolKey((item?.goldSymbols || item?.gold || [])[0] || '');
  if (/\.py(?:::|$)/i.test(sample)) return 'python';
  if (/\.tsx?(?:::|$)/i.test(sample)) return 'ts';
  return 'js';
}

function cneSummarizeSymbolGroup(rows, k) {
  const n = rows.length;
  if (n === 0) return { count: 0, symbolRecallAt1: 0, symbolRecallAt5: 0, symbolRecallAtK: 0, symbolPrecisionAtK: 0, symbolF1AtK: 0 };
  const sum = rows.reduce((acc, r) => ({
    r1: acc.r1 + r.r1, r5: acc.r5 + r.r5, rk: acc.rk + r.rk, pk: acc.pk + r.pk, f1: acc.f1 + r.f1
  }), { r1: 0, r5: 0, rk: 0, pk: 0, f1: 0 });
  return {
    count: n, k,
    symbolRecallAt1: sum.r1 / n,
    symbolRecallAt5: sum.r5 / n,
    symbolRecallAtK: sum.rk / n,
    symbolPrecisionAtK: sum.pk / n,
    symbolF1AtK: sum.f1 / n
  };
}

export function evaluateSymbolNavCases(cases, opts = {}) {
  const k = Math.max(1, Number(opts.k) || 10);
  const list = Array.isArray(cases) ? cases : [];
  const scoredRows = list.map((item) => {
    const goldRaw = item?.goldSymbols || item?.gold || [];
    const predRaw = typeof opts.retriever === 'function' ? opts.retriever(item, k) : (item?.predictedSymbols || item?.predicted || []);
    const goldCount = new Set(goldRaw.map(cneNormalizeSymbolKey).filter(Boolean)).size;
    const topK = cneDedupeTopSymbols(predRaw, k);
    const rk = computeSymbolRecallAtK(predRaw, goldRaw, k);
    const hits = rk * goldCount;
    const pk = topK.length > 0 ? Math.min(1, hits / topK.length) : 0;
    const f1 = (rk + pk) > 0 ? (2 * rk * pk) / (rk + pk) : 0;
    return {
      id: item?.id || item?.query || '',
      language: cneInferSymbolLang(item),
      r1: computeSymbolRecallAtK(predRaw, goldRaw, 1),
      r5: computeSymbolRecallAtK(predRaw, goldRaw, 5),
      rk, pk, f1
    };
  });
  const byLanguage = {};
  for (const row of scoredRows) {
    if (!byLanguage[row.language]) byLanguage[row.language] = [];
    byLanguage[row.language].push(row);
  }
  const languageBreakdown = {};
  for (const [lang, grp] of Object.entries(byLanguage)) languageBreakdown[lang] = cneSummarizeSymbolGroup(grp, k);
  return { ...cneSummarizeSymbolGroup(scoredRows, k), byLanguage: languageBreakdown, cases: scoredRows };
}

const CNE_SYMBOL_EXPAND_FACTOR = 4;
const CNE_DEFAULT_STACKTRACE_COLLOQUIAL_CASES = Object.freeze([
  { id: 'st-locate-rank', kind: 'stacktrace', query: 'TypeError: kneedleElbowCount is not a function\n    at clRankCandidates (runner/cockpit/cockpit-locate.mjs:191:10)', gold: ['runner/cockpit/cockpit-locate.mjs', 'runner/core/cbm-export-truth.mjs'], goldSymbols: ['kneedleElbowCount', 'cmdLocate'] },
  { id: 'st-capsule-prefix', kind: 'stacktrace', query: 'Error: static prefix drift at verifyCapsulePrefixContinuation (runner/core/capsule-markdown.mjs:12:5)', gold: ['runner/core/capsule-markdown.mjs'], goldSymbols: ['runner/core/capsule-markdown.mjs::verifyCapsulePrefixContinuation'] },
  { id: 'st-ratchet-rollback', kind: 'stacktrace', query: 'ReferenceError: evaluateAndApplyRatchetStep is not defined\n    at runner/dsh/autopilot/campaign-autopilot.mjs:234:5', gold: ['runner/dsh/autopilot/campaign-autopilot.mjs', 'runner/dsh/autopilot/ratchet-selector.mjs'], goldSymbols: ['evaluateAndApplyRatchetStep'] },
  { id: 'st-spiller-budget', kind: 'stacktrace', query: 'RangeError: output overflow at maybeSpillHookOutput (runner/shared/hook-output-spiller.mjs:25:9)', gold: ['runner/shared/hook-output-spiller.mjs'], goldSymbols: ['maybeSpillHookOutput'] },
  { id: 'col-capsule-cache', kind: 'colloquial', query: '胶囊静态前缀缓存校验和动态尾部拼接在哪', gold: ['runner/core/capsule-markdown.mjs', 'runner/core/hermetic-capsule.mjs'], goldSymbols: ['verifyCapsulePrefixContinuation'] },
  { id: 'col-autopilot-brief', kind: 'colloquial', query: '过夜挂机检查点恢复和早间简报生成', gold: ['runner/dsh/autopilot/autopilot-state.mjs', 'runner/dsh/autopilot/campaign-autopilot.mjs'], goldSymbols: ['loadAutopilotCheckpoint'] },
  { id: 'col-bracket-sort', kind: 'colloquial', query: '编辑时检查括号没闭合和布尔排序陷阱的地方', gold: ['skill/lint-edit/header-hazards.mjs', 'skill/lint-edit.mjs'], goldSymbols: ['checkUnclosedBracketBalance'] },
  { id: 'col-pagerank-locate', kind: 'colloquial', query: '按 token 预算跑 PageRank 找种子文件', gold: ['runner/cockpit/cockpit-locate.mjs', 'runner/core/cbm-rank.mjs'], goldSymbols: ['personalizedPageRank'] }
]);

function cneCollectPredictedSymbols(root, query, retrievedFiles, k) {
  const preds = [...extractStacktraceAnchors(query).symbols];
  for (const file of retrievedFiles.slice(0, k)) {
    for (const ex of queryCbmFileExports(root, file)) preds.push(`${file}::${ex.name}`);
  }
  return preds;
}

const DEFAULT_STACKTRACE_EVAL_K = 5;

function cneResolveStackEvalSpec(rootOrCases, opts) {
  const isCaseArray = Array.isArray(rootOrCases);
  const absRoot = resolve(isCaseArray ? (opts.root || process.cwd()) : (rootOrCases || process.cwd()));
  const k = Math.max(1, Number(opts.k) || DEFAULT_STACKTRACE_EVAL_K);
  const cases = isCaseArray ? rootOrCases : (Array.isArray(opts.cases) ? opts.cases : CNE_DEFAULT_STACKTRACE_COLLOQUIAL_CASES);
  const retrieveFn = typeof opts.retriever === 'function' ? opts.retriever : (item, topK) => retrieveLocate(absRoot, item.query, topK);
  return { absRoot, k, cases, retrieveFn };
}

function cneScoreSingleStackCase(absRoot, item, k, retrieveFn, symScores) {
  const t0 = performance.now();
  const retrieved = retrieveFn(item, k);
  const rec = { retrieved, gold: item.gold || [], outputChars: 0, ms: performance.now() - t0 };
  const goldSyms = Array.isArray(item.goldSymbols) ? item.goldSymbols : [];
  if (goldSyms.length > 0) {
    const predSyms = Array.isArray(item.predictedSymbols) ? item.predictedSymbols : cneCollectPredictedSymbols(absRoot, item.query, retrieved, k);
    symScores.push(computeSymbolRecallAtK(predSyms, goldSyms, k * CNE_SYMBOL_EXPAND_FACTOR));
  }
  return rec;
}

export function evaluateStacktraceAndColloquialCases(rootOrCases, opts = {}) {
  const { absRoot, k, cases, retrieveFn } = cneResolveStackEvalSpec(rootOrCases, opts);
  const fileRuns = [], stackRuns = [], colRuns = [], symScores = [];
  for (const item of cases) {
    const rec = cneScoreSingleStackCase(absRoot, item, k, retrieveFn, symScores);
    fileRuns.push(rec);
    (item.kind === 'colloquial' ? colRuns : stackRuns).push(rec);
  }
  const symbolRecallAtK = symScores.length > 0 ? symScores.reduce((s, v) => s + v, 0) / symScores.length : 0;
  return { k, totalCases: cases.length, all: scoreRun(fileRuns), stacktrace: scoreRun(stackRuns), colloquial: scoreRun(colRuns), symbolRecallAtK };
}

const CNE_RETRIEVERS = { grep: retrieveGrep, fts: retrieveFts, locate: retrieveLocate };

function cneEvalDataset(root, items, fn, k) {
  const runs = items.map((item) => {
    const meta = { outputChars: 0 };
    const t0 = performance.now();
    const retrieved = fn(root, item.query, k, meta);
    return { retrieved, gold: item.gold, outputChars: meta.outputChars, ms: performance.now() - t0 };
  });
  return scoreRun(runs);
}

function cneParseCliArgs(argv) {
  const opts = { k: 10, json: false, out: null, symbolCases: null, only: ['grep', 'fts', 'locate'], root: process.cwd() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--k' && argv[i + 1]) opts.k = Math.max(1, Number(argv[++i]) || 10);
    else if (a === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (a === '--symbol-cases' && argv[i + 1]) opts.symbolCases = argv[++i];
    else if (a === '--stacktrace-eval') opts.stacktraceEval = true;
    else if (a === '--root' && argv[i + 1]) opts.root = resolve(argv[++i]);
    else if (a === '--only' && argv[i + 1]) opts.only = argv[++i].split(',').map((s) => s.trim()).filter((s) => Object.hasOwn(CNE_RETRIEVERS, s));
  }
  return opts;
}

function cneFormatReport(report) {
  const lines = [`DoneGate 导航评测（k=${report.k}，git=${report.datasets.git} 题，hidden=${report.datasets.hidden} 题，全集=${report.datasets.all} 题）`, ''];
  const pct = (v) => `${(v * 100).toFixed(1)}%`;
  for (const name of Object.keys(report.results)) {
    lines.push(`[${name}]`);
    for (const split of ['git', 'hidden', 'all']) {
      const m = report.results[name][split];
      lines.push(`  ${split.padEnd(6)} n=${String(m.count).padEnd(3)} R@1=${pct(m.recallAt1).padStart(5)} R@5=${pct(m.recallAt5).padStart(5)} R@10=${pct(m.recallAt10).padStart(5)} MRR=${m.mrr.toFixed(3)} tok=${m.avgTokens.toFixed(1)} ms=${m.avgMs.toFixed(2)}`);
    }
  }
  return lines.join('\n');
}

export function runNavEval(root, { k = 10, only = ['grep', 'fts', 'locate'], saveDataset = false } = {}) {
  const absRoot = resolve(root || process.cwd());
  const cbm = openCbmGraphHandle(absRoot);
  if (!cbm) {
    return { error: 'no-cbm', exitCode: 3, k, datasets: { git: 0, hidden: 0, all: 0 }, results: {} };
  }
  const gitItems = buildGitDataset(absRoot, { maxCommits: 400, maxQuestions: 150, save: Boolean(saveDataset) });
  const hiddenPath = join(absRoot, 'tests', 'cockpit-nav-eval', 'hidden-deps.json');
  const hiddenItems = existsSync(hiddenPath) ? JSON.parse(readFileSync(hiddenPath, 'utf8')) : [];
  const allItems = [...gitItems, ...hiddenItems];
  if (allItems.length === 0) {
    return { error: 'empty-dataset', exitCode: 3, k, datasets: { git: 0, hidden: 0, all: 0 }, results: {} };
  }
  const activeOnly = Array.isArray(only) ? only.filter((s) => Object.hasOwn(CNE_RETRIEVERS, s)) : ['grep', 'fts', 'locate'];
  const results = {};
  for (const name of activeOnly) {
    const fn = CNE_RETRIEVERS[name];
    results[name] = {
      git: cneEvalDataset(absRoot, gitItems, fn, k),
      hidden: cneEvalDataset(absRoot, hiddenItems, fn, k),
      all: cneEvalDataset(absRoot, allItems, fn, k)
    };
  }
  return { generatedAt: new Date().toISOString(), k, datasets: { git: gitItems.length, hidden: hiddenItems.length, all: allItems.length }, results };
}

function main() {
  const opts = cneParseCliArgs(process.argv.slice(2));
  if (opts.symbolCases) {
    const rawCases = JSON.parse(readFileSync(resolve(opts.root, opts.symbolCases), 'utf8'));
    console.log(JSON.stringify(evaluateSymbolNavCases(rawCases, { k: opts.k }), null, 2));
    process.exit(0);
  }
  if (opts.stacktraceEval) {
    console.log(JSON.stringify(evaluateStacktraceAndColloquialCases(opts.root, { k: opts.k }), null, 2));
    process.exit(0);
  }
  const report = runNavEval(opts.root, { k: opts.k, only: opts.only, saveDataset: true });
  if (report.error === 'no-cbm') {
    console.error('缺少 CBM 图谱索引，无法运行导航评测。');
    process.exit(3);
  }
  if (report.error === 'empty-dataset') {
    console.error('评测数据集为空。');
    process.exit(3);
  }
  const text = opts.json ? JSON.stringify(report, null, 2) : cneFormatReport(report);
  if (opts.out) {
    const outAbs = resolve(opts.root, opts.out);
    mkdirSync(dirname(outAbs), { recursive: true });
    writeFileSync(outAbs, (opts.json || opts.out.endsWith('.json')) ? JSON.stringify(report, null, 2) + '\n' : text + '\n', 'utf8');
  }
  console.log(text);
  process.exit(0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
