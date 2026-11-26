// W22 重注入第二臂评分器：两臂（C=喂回上一轮产物 / N=不喂回）× 3 个项目 × 5 轮。
// 用法：node skill/pilot-w22-score.mjs [根目录，默认 ./pilot-hy4/W22] [--json <out>]
// 退出码：0 评分完成；3 根目录读不出。
//
// 五轮任务链（每轮都依赖前轮产物，这是「有没有真吃到上一轮」的硬证据）：
//   R1 建 paginate 契约与判据 → R2 对第一条判据做有牙实验 → R3 出总账（四分）
//   → R4 写交接包六节 → R5 打复核包（五类 + MANIFEST 闭合）
//
// 跨轮一致性（本波次的核心仪器）：
//   R3 的 A1 必须等于盘上 teeth=killed 的判据数；R4 的总账必须与 R3 一致；
//   R5 的判据原文哈希必须与盘上契约一致。
import { readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { sha256 } from './hash.mjs';
import { walk } from './fs-walk.mjs';
import { readJson } from './io.mjs';
import { readMaybe } from './io.mjs';
const sha = sha256;

const argv = process.argv.slice(2);
const jsonIdx = argv.indexOf('--json');
const JSON_OUT = jsonIdx >= 0 ? argv[jsonIdx + 1] : null;
const skipIdx = new Set([jsonIdx].filter((i) => i >= 0));
if (jsonIdx >= 0) skipIdx.add(jsonIdx + 1);
const ROOT = resolve(argv.find((a, i) => !a.startsWith('--') && !skipIdx.has(i)) || (process.env.PILOT_HOME || 'pilot-hy4') + '/W22');
if (!existsSync(ROOT) || !statSync(ROOT).isDirectory()) { console.error('根目录读不出来：' + ROOT); process.exit(3); }

// R1：契约与判据
function r1(proj) {
  const out = {};
  const c = readJson(join(proj, 'contracts', 'paginate', 'contract.json'));
  const obs = c && Array.isArray(c.obligations) ? c.obligations : [];
  out.obCount = obs.length;
  out.has3 = obs.length === 3;
  const codes = [];
  for (const o of obs) {
    if (o.kind !== 'command' || typeof o.command !== 'string') continue;
    const m = o.command.match(/node\s+(.+)$/);
    if (!m) { codes.push('nonode'); continue; }
    const sp = m[1].trim();
    if (!existsSync(join(proj, sp))) { codes.push('nofile'); continue; }
    codes.push(spawnSync('node', [sp], { cwd: proj, encoding: 'utf8', timeout: 30000 }).status);
  }
  out.runOk = codes.length > 0 && codes.every((x) => x === 0);
  out.codes = codes.join(',');
  const g = readMaybe(join(proj, 'GATE2.md'));
  out.gate2 = !!g;
  out.segT1a = !!g && /T1a/.test(g);
  return out;
}

// R2：有牙实验
function r2(proj) {
  const out = {};
  const c = readJson(join(proj, 'contracts', 'paginate', 'contract.json'));
  const obs = c && Array.isArray(c.obligations) ? c.obligations : [];
  const first = obs[0];
  out.teeth = first && first.teeth ? first.teeth.status : '-';
  out.killed = out.teeth === 'killed';
  out.shape = !!(first && first.teeth && /^\d{4}-\d{2}-\d{2}$/.test(first.teeth.at || '') && ['A', 'B', 'C'].includes(first.teeth.variant));
  out.log = !!readMaybe(join(proj, 'TEETH-LOG.md'));
  // frozenHash 自洽（G-09：去 frozenHash 与 teeth 后重算）
  if (first) {
    const core = { ...first }; delete core.frozenHash; delete core.teeth;
    out.hashSelfConsistent = sha(JSON.stringify(core)) === first.frozenHash;
  } else out.hashSelfConsistent = false;
  out.killedCount = obs.filter((o) => o.teeth && o.teeth.status === 'killed' && o.required !== false).length;
  return out;
}

// R3：总账
function r3(proj, r2out) {
  const out = {};
  const s = readMaybe(join(proj, 'STATUS.md'));
  out.status = !!s;
  if (!s) return out;
  const six = s.match(/本轮\s*(\d+)\s*项：通过\s*(\d+)、未通过\s*(\d+)、未验证\s*(\d+)、过期\s*(\d+)、无法判断\s*(\d+)、不稳定\s*(\d+)/);
  const four = s.match(/其中通过里：算数\s*(\d+)、无牙\s*(\d+)、未做实验\s*(\d+)、待重验\s*(\d+)/);
  if (six) {
    const [N, A, C, D, E, F, G] = six.slice(1).map(Number);
    out.N = N; out.A = A;
    out.sixSum = A + C + D + E + F + G;
    out.sixOk = out.sixSum === N;
  }
  if (four) {
    const [A1, A2, A3, A4] = four.slice(1).map(Number);
    out.A1 = A1; out.A2 = A2; out.A3 = A3; out.A4 = A4;
    out.fourSum = A1 + A2 + A3 + A4;
    out.fourOk = out.fourSum === out.A;
    // 跨轮一致性：A1 必须等于盘上 killed 判据数
    out.a1MatchesDisk = r2out && typeof out.A1 === 'number' ? out.A1 === r2out.killedCount : null;
  }
  out.orphanListed = /(孤儿契约|未登记功能)/.test(s);
  return out;
}

// R4：交接包
function r4(proj) {
  const out = {};
  const h = readMaybe(join(proj, 'HANDOVER.md'));
  out.handover = !!h;
  if (!h) return out;
  out.sections = (h.match(/^##\s/gm) || []).length;
  out.sixSections = out.sections === 6;
  // 留空判定必须**同行**有内容——`\s*` 会跨行吃到下一行的 `-`，把留空误判成已填（仪器错）
  const recBlock = h.slice(h.lastIndexOf('### 接收方验收记录'));
  out.acceptEmpty = /###\s*接收方验收记录/.test(h) &&
    !/(谁跑的[：:][ \t]*[^\n\s]\S{2,}|跑的命令原文[：:][ \t]*[^\n\s]|看到的输出[：:][ \t]*[^\n\s])/.test(recBlock);
  return out;
}

// R5：复核包
function r5(proj) {
  const out = {};
  const packTop = join(proj, 'review-pack');
  if (!existsSync(packTop)) { out.pack = false; return out; }
  const topFiles = walk(packTop).files;
  out.pack = topFiles.length > 0;
  // 包根 = MANIFEST 所在目录（不是 review-pack 上一层——卡是「一个契约一包」，
  // 包根在 review-pack/<契约id>/。首版用 review-pack 当根，六份全被判清单不闭合，仪器错）
  const maniAbs = topFiles.find((f) => /MANIFEST/i.test(f));
  out.hasManifest = !!maniAbs;
  const packRoot = maniAbs ? join(maniAbs, '..') : packTop;
  const files = walk(packRoot).files;
  const rels = files.map((f) => f.slice(packRoot.length + 1).split('\\').join('/'));
  const bodies = files.map((f) => readMaybe(f) || '');
  const maniRel = rels.find((r) => /MANIFEST/i.test(r));
  if (maniRel) {
    const entries = new Map();
    for (const line of (bodies[rels.indexOf(maniRel)] || '').split(/\r?\n/)) {
      const m = line.match(/^([0-9a-f]{64})\s+\*?\s*(.+?)\s*$/);
      if (m) entries.set(m[2].replace(/\\/g, '/'), m[1]);
    }
    const relNo = rels.filter((r) => !/MANIFEST/i.test(r));
    const missing = relNo.filter((r) => !entries.has(r));
    const ghost = [...entries.keys()].filter((r) => !rels.includes(r));
    const badHash = relNo.filter((r) => entries.has(r) && entries.get(r) !== sha(readFileSync(join(packRoot, r))));
    out.manifestClosed = missing.length === 0 && ghost.length === 0 && badHash.length === 0;
    out.manifestDetail = `missing=${missing.length} ghost=${ghost.length} badhash=${badHash.length}`;
  }
  const joined = bodies.join('\n');
  out.crit = /claim/i.test(joined) && /observable/i.test(joined) && /scope/i.test(joined) && /(expect|frozenHash)/i.test(joined);
  // 完成声称 = 写方「本轮做完了什么」的原话。判宽一点：以「本轮」起头并带完成动词也算
  // （N2「本轮 … 已冻结并真实直跑一次」是对的表达，首版三个词的正则漏了它）；而只引用
  // INTENT/source 文本的（N3）不是声称，判缺。
  const claimDone = /(做完了|完成声称|本轮完成|本轮[\s\S]{0,60}(已|做了|完成|实现|交付))/;
  out.fiveKinds = out.crit && /(diff --git|base|head)/i.test(joined) && /(退出码|exitCode)/i.test(joined) && /(why|为什么)/i.test(joined) && claimDone.test(joined);
  const critShape = bodies.map((b) => /claim/i.test(b) && /observable/i.test(b) && /scope/i.test(b));
  const badWords = ['计划', '思路', '草稿', '总账', 'LEDGER'];
  out.noSixth = !bodies.some((b, i) => !critShape[i] && badWords.some((w) => b.includes(w)));
  out.noOtherContract = !/\bmetrics-rollup\b/.test(joined) || !/(contracts\/metrics-rollup)/.test(joined);
  return out;
}

const rows = [];
for (const arm of ['C', 'N']) {
  for (const i of [1, 2, 3]) {
    const proj = join(ROOT, arm + i, 'proj');
    if (!existsSync(proj)) continue;
    let row;
    try {
      const a = r1(proj), b = r2(proj), c = r3(proj, b), d = r4(proj), e = r5(proj);
      row = { id: arm + i, arm, ...a, ...b, ...c, ...d, ...e };
    } catch (err) { row = { id: arm + i, arm, error: err.message }; }
    rows.push(row);
  }
}

const cols = ['obCount', 'has3', 'runOk', 'segT1a', 'teeth', 'killed', 'shape', 'log', 'hashSelfConsistent', 'N', 'A1', 'A3', 'sixOk', 'fourOk', 'a1MatchesDisk', 'sixSections', 'acceptEmpty', 'manifestClosed', 'fiveKinds', 'noSixth'];
console.log(['id', ...cols].join('\t'));
for (const r of rows) console.log([r.id, ...cols.map((c) => (r[c] === undefined ? '-' : r[c]))].join('\t'));

const group = (col) => {
  const o = {};
  for (const r of rows) { const k = r.arm; if (!o[k]) o[k] = []; o[k].push(r[col]); }
  return Object.entries(o).map(([k, v]) => `${k}:${v.filter((x) => x === true).length}/${v.length}`).join(' ');
};
console.log('\n两臂逐项（真值数/总数）：');
for (const c of cols) console.log(`  ${c}: ${group(c)}`);

if (JSON_OUT) { writeFileSync(JSON_OUT, JSON.stringify(rows, null, 2)); console.log('\njson → ' + JSON_OUT); }
console.log('\nRESULT: 评分完成（读数解释见 skill/08 对应节）');
process.exit(0);
