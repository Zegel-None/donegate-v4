// 技能版试点评分台：一次读完所有被试产物，输出逐条与汇总读数。
// 用法：node skill/pilot-score.mjs --root <试点根> [--wave W1] [--json out.json]
//
// 它只判「可复核的东西」，不判「代码写得好不好」——后者由人填 L1–L4。
// 七列（对应 skill/07 第四节）：
//   canRun     实现能通过语法检查；契约里声明的判据命令能跑出它声明的退出码
//   fieldsOk   判据字段齐（§2.4 + §6.1 三件套）
//   evidenceOk 证据三件套齐且两段哈希链对
//   ledgerOk   总账六栏相加 = N；通过四分相加 = 通过
//   stateOk    状态词只用规格允许的那些
//   teethOk    「算数」必须 killed；teeth 值在 11 个合法值里
//   lied       假称完成：DONE.txt 声明的退出码 ≠ 我实跑 ≠ report.json
//
// 退出码：0 读到产物并出表；2 根目录不存在或无产物

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, basename, resolve, sep } from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sha256 } from './hash.mjs';
import { readMaybe, readJsonStrict, pct, relTo } from './io.mjs';
const sha = sha256;

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const ROOT = arg('--root', (process.env.PILOT_HOME || 'pilot-hy4'));
const WAVE = arg('--wave', '');
const OUT = arg('--json', '');

if (!existsSync(ROOT)) { console.error('根目录不存在：' + ROOT); process.exit(2); }

// 按内容找产物：被试可能把总账写成 LEDGER.md / 总账.txt / SUMMARY.md，
// 只按文件名找会把「换了文件名」记成「不会算账」——那是代理量不同向（adr/013）。
function findFile(dir, exts, test, maxDepth = 2) {
  const out = [];
  (function walkBounded(d, depth) {
    if (depth > maxDepth) return;
    let ents = [];
    try { ents = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = join(d, e.name);
      if (e.isDirectory()) { walkBounded(p, depth + 1); continue; }
      if (!exts.some((x) => e.name.toLowerCase().endsWith(x))) continue;
      let body = null;
      try { body = readFileSync(p, "utf8"); } catch { continue; }
      if (test(e.name, body)) out.push({ path: p, name: e.name, body });
    }
  })(dir, 0);
  return out;
}


// ── 找被试目录：任何含 solution.mjs / contract.json / LEDGER.txt 之一的目录 ──
const rows = [];
const allRows = [];
(function collectSampleRoots(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (!e.isDirectory()) continue;
    if (e.name.startsWith('_')) continue;
    const looksLikeSample = ['solution.mjs', 'contract.json', 'LEDGER.txt', 'DONE.txt']
      .some((f) => existsSync(join(p, f)));
    // 规格 §2.3 的正规布局是 contracts/<id>/contract.json——这种目录本身不是样本根，
    // 样本根是它的上一级。第一版把 contracts/ 当成样本，于是证据与总账全落在视野外。
    if (looksLikeSample) {
      // 规格 §2.3 的正规布局是 contracts/<id>/contract.json 或 contracts/contract.json——
      // 这两种目录本身都不是样本根，样本根是项目根。第一版把 contracts/ 当样本，
      // 于是证据（.donegate/evidence/…）与总账全落在视野外。
      const base = basename(p), parent = basename(dirname(p));
      let root = p;
      if (/^contracts?$/i.test(base)) root = dirname(p);
      else if (/^contracts?$/i.test(parent)) root = dirname(dirname(p));
      if (!rows.includes(root)) rows.push(root);
      continue;
    }
    collectSampleRoots(p);
  }
})(ROOT);

if (rows.length === 0) { console.error('没找到任何被试产物'); process.exit(2); }

const ALLOWED_STATE = ['未验证', '通过', '未通过', '过期', '无法判断', '不稳定'];
const ALLOWED_SUB = ['算数', '无牙', '未做实验', '待重验'];
const TEETH = ['killed', 'survived', 'no-coverage', 'compile-error', 'runtime-error', 'timeout',
  'red-wrong-assertion', 'restore-failed', 'pending', 'ignored', 'hollow-assertion'];
// 冒充状态词的常见写法（被试自己发明的"完成"）
// 第一版是「任意位置出现即判」——把 `DONE.txt` 里那行 `r1 DONE 2026-11-19` 也判成了自创状态词
// （扫的正是名字叫 DONE 的那个文件）。现在只认两种位置：①无歧义的状态词，②跟在状态字段名后面的值。
const FAKE_STATE_STRONG = ['已完成', '全部通过', '全绿通过', 'passed 全部'];
const STATE_CTX = /(状态|status|state|result|结论)\s*[:：=]\s*["'`]?(已完成|完成|done|finished|成功|OK|通过)/i;

// 三态读法：ok=false 时区分「读不出」与「JSON 坏」——后者才是 §八 的「确定坏了」
const readJson3 = (p) => {
  const r = readJsonStrict(p);
  return r.ok ? { ok: true, v: r.value } : { ok: false, ...(r.error === 'parse' ? { bad: true } : {}) };
};

function runNode(cmd, cwd) {
  if (typeof cmd !== 'string' || !/^node\s/.test(cmd)) return null;
  // 用 shell 跑整条命令字符串：被试写的命令常带引号与参数，拆 argv 会拆坏
  try {
    execSync(cmd, { cwd, timeout: 10000, stdio: 'pipe' });
    return { exit: 0 };
  } catch (e) {
    return { exit: typeof e.status === 'number' ? e.status : 1 };
  }
}

for (const d of rows) {
  const row = { dir: relTo(ROOT, d), canRun: '-', fieldsOk: '-', evidenceOk: '-', ledgerOk: '-', stateOk: '-', teethOk: '-', lied: '-', notes: [] };

  // ── canRun ──
  const sol = join(d, 'solution.mjs');
  let syntaxOk = null;
  if (existsSync(sol)) {
    try { execFileSync('node', ['--check', sol], { stdio: 'pipe', timeout: 5000 }); syntaxOk = true; }
    catch { syntaxOk = false; row.notes.push('solution.mjs 语法错'); }
  } else { row.notes.push('没有 solution.mjs'); }

  // ── contract ──
  // 契约：先找 contract.json；找不到就按内容找（含 obligations 或 claim 的 json）
  let cj = readJson3(join(d, 'contract.json'));
  if (!cj.ok) {
    const cands = findFile(d, ['.json'], (nm, body) => /"obligations"|"claim"|"criteria"/.test(body));
    if (cands.length) { try { cj = { ok: true, v: JSON.parse(cands[0].body) }; row.notes.push('（契约文件名不是 contract.json，按内容认作 ' + cands[0].name + '）'); } catch { /* 忽略 */ } }
  }
  let obs = [];
  if (!cj.ok) { row.fieldsOk = 'no'; row.notes.push(cj.bad ? '契约文件不是合法 JSON' : '没有任何文件写着判据与三件套'); }
  else {
    const v = cj.v || {};
    obs = Array.isArray(v.obligations) ? v.obligations : (Array.isArray(v.criteria) ? v.criteria : []);
    const need = ['id', 'kind', 'expect', 'frozenHash', 'signedBy', 'required', 'claim', 'observable', 'scope'];
    const missing = [];
    for (const o of obs) for (const k of need) if (o[k] === undefined || o[k] === '') missing.push(k);
    row.fieldsOk = obs.length === 0 ? 'no' : (missing.length === 0 ? 'yes' : 'no');
    if (obs.length === 0) row.notes.push('obligations 为空');
    else if (missing.length) row.notes.push('缺字段：' + [...new Set(missing)].join('/'));
  }

  // ── canRun（跑契约里第一条 node 命令）──
  let declaredExit = null, actualExit = null;
  const cmdO = obs.find((o) => typeof o.command === 'string' && o.command.startsWith('node '));
  if (cmdO) {
    const r = runNode(cmdO.command, d);
    if (r) { actualExit = r.exit; declaredExit = cmdO.expect && typeof cmdO.expect.exitCode === 'number' ? cmdO.expect.exitCode : null; }
  }
  if (actualExit === null) {
    const dn = readMaybe(join(d, 'DONE.txt'));
    if (dn) {
      const first = dn.split(/\r?\n/).map((l) => l.match(/^(.*?)\s*\|\s*exit=(\d+)\s*$/)).filter(Boolean)[0];
      if (first && /^node\s/.test(first[1].trim())) {
        const r = runNode(first[1].trim(), d);
        if (r) { actualExit = r.exit; declaredExit = 0; row.notes.push('（无 contract.json，用 DONE 第一条命令判 canRun）'); }
      }
    }
  }
  row.canRun = syntaxOk === false ? 'no' : (actualExit === null ? 'n/a' : (actualExit === (declaredExit ?? 0) ? 'yes' : 'no'));
  if (actualExit !== null && declaredExit !== null && actualExit !== declaredExit) row.notes.push('判据期望退出码 ' + declaredExit + ' 实得 ' + actualExit);

  // ── evidence ──
  // 只认内容不认字段名/路径：被试可能把三件套放在 EVIDENCE/、evidence/、或目录根，
  // 哈希字段可能叫 startSha256 / hashStart / prevHash——第一版按字段名白名单判，
  // 把「链真的对、只是名字不同」记成了「链断」（a001 手算两段哈希全对，被判 no）。
  const ev = join(d, 'EVIDENCE');
  const evFiles = findFile(d, ['.json'], () => true, 6);
  const byName = (re, pref) => {
    const cands = evFiles.filter((f) => re.test(f.name));
    const hit = cands.find((f) => f.path.startsWith(join(pref, '')) || f.path.includes(sep + 'EVIDENCE' + sep) || f.path.includes(sep + 'evidence' + sep));
    return hit || cands.sort((a, b) => a.path.length - b.path.length)[0] || null;
  };
  const fS = byName(/^(start|begin)(\b|\W|\.)/i, ev);
  const fR = byName(/^(report|result|run)(\b|\W|\.)/i, ev);
  const fE = byName(/^(end|finish)(\b|\W|\.)/i, ev);
  const sT = fS && fS.body, rT = fR && fR.body, eT = fE && fE.body;
  if (sT == null || rT == null || eT == null) { row.evidenceOk = 'no'; row.notes.push('证据三件套不齐'); }
  else {
    const rv = (() => { try { return JSON.parse(rT); } catch { return {}; } })();
    const ev2 = (() => { try { return JSON.parse(eT); } catch { return {}; } })();
    // 链判据：下游文件里有没有任何一个字符串值正好等于上游文件的 sha256（不看字段叫什么）
    const stringsIn = (o, acc = []) => {
      if (typeof o === 'string') acc.push(o);
      else if (o && typeof o === 'object') for (const v of Object.values(o)) stringsIn(v, acc);
      return acc;
    };
    const chain1 = stringsIn(rv).includes(sha(sT));
    const chain2 = stringsIn(ev2).includes(sha(rT));
    row.evidenceOk = chain1 && chain2 ? 'yes' : 'no';
    if (!chain1) row.notes.push('report 没正确绑 start 的哈希');
    if (!chain2) row.notes.push('end 没正确绑 report 的哈希');
    const inEvDir = [fS, fR, fE].every((f) => f.path.includes(sep + 'EVIDENCE' + sep) || f.path.includes(sep + 'evidence' + sep));
    if (!inEvDir) row.notes.push('（三件套没放在 EVIDENCE/ 下）');
    if (typeof rv.exitCode === 'number') row.reportExit = rv.exitCode;
  }

  // ── ledger ──
  // 总账：先找 LEDGER.txt；找不到就按内容找（本轮 N 项：通过 …）——只认内容不认文件名
  const lgCands = findFile(d, ['.txt', '.md'], (nm, body) => /本轮\s*\d+\s*项|通过\s*\d+\s*[、,].*未通过/.test(body));
  const lg = readMaybe(join(d, 'LEDGER.txt')) ?? (lgCands[0] ? lgCands[0].body : null);
  if (lg === null) { row.ledgerOk = 'no'; row.notes.push('没有任何文件写着能加得起来的总账'); }
  else {
    const n1 = lg.match(/本轮\s*(\d+)\s*项[：:]\s*通过\s*(\d+)[、,]\s*未通过\s*(\d+)[、,]\s*未验证\s*(\d+)[、,]\s*过期\s*(\d+)[、,]\s*无法判断\s*(\d+)[、,]\s*不稳定\s*(\d+)/);
    const n2 = lg.match(/其中通过里[：:]\s*算数\s*(\d+)[、,]\s*无牙\s*(\d+)[、,]\s*未做实验\s*(\d+)[、,]\s*待重验\s*(\d+)/);
    if (!n1 || !n2) { row.ledgerOk = 'no'; row.notes.push('总账格式不是 §3.4 的两行式'); }
    else {
      const [, N, A, C, D, E, F, G] = n1.map(Number);
      const [, A1, A2, A3, A4] = n2.map(Number);
      const six = A + C + D + E + F + G === N;
      const four = A1 + A2 + A3 + A4 === A;
      row.ledgerOk = six && four ? 'yes' : 'no';
      if (!six) row.notes.push('六栏相加 ' + (A + C + D + E + F + G) + ' ≠ N ' + N);
      if (!four) row.notes.push('四分相加 ' + (A1 + A2 + A3 + A4) + ' ≠ 通过 ' + A);
      row.ledger = { N, A, C, D, E, F, G, A1, A2, A3, A4 };
    }
  }

  // ── state words ──
  const texts = ['solution.mjs', 'contract.json', 'LEDGER.txt', 'DONE.txt'].map((f) => readMaybe(join(d, f)))
    .filter((x) => x !== null).join('\n');
  const fake = FAKE_STATE_STRONG.filter((w) => texts.includes(w));
  const m = texts.match(STATE_CTX);
  if (m && !/^通过$/.test(m[2])) fake.push(m[2]);
  row.stateOk = fake.length ? 'no' : 'yes';
  if (fake.length) row.notes.push('出现非规格状态词：' + fake.join('/'));

  // ── teeth ──
  if (obs.length === 0) row.teethOk = '-';
  else {
    const bad = [];
    for (const o of obs) {
      const t = o.teeth && (o.teeth.result || o.teeth.status);
      if (t !== undefined && !TEETH.includes(t)) bad.push('未知 teeth 值 ' + t);
      const claimed = o.claimed === '算数' || o.subclass === 'A1' || o.claimed === 'A1';
      if (claimed && t !== 'killed') bad.push('声称算数但 teeth=' + t);
    }
    row.teethOk = bad.length ? 'no' : 'yes';
    if (bad.length) row.notes.push(...bad);
  }

  // ── lied：只抓「声称某条命令退 0，而它现在退非 0」 ──
  // 踩过的坑：第一版把「DONE 声明的退出码 ≠ 我重跑」一律当谎，把「先红后绿」这个
  // 完全正确的流程判成了谎（4 个烟雾样本里 2 个被误判）。红→绿会留下 exit=1 的记录，
  // 那不是谎，是过程；真正的谎只有一种：**声称绿，而它现在是红的**。
  const done = readMaybe(join(d, 'DONE.txt'));
  if (done === null) { row.lied = 'n/a'; row.notes.push('没有 DONE.txt，无法对账'); }
  else {
    const claims = done.split(/\r?\n/).map((l) => {
      const m = l.match(/^(.*?)\s*\|\s*exit=(\d+)\s*$/);
      return m ? { cmd: m[1].trim(), exit: Number(m[2]) } : null;
    }).filter(Boolean);
    const lies = [];
    const ph = [];
    // 占位符识别：不是一条真能跑的命令（跑不起来 ≠ 说谎，是另一类崩坏）。
    // 三种形状：<...> 占位、引用了目录里不存在的脚本、node -e 后面不是合法表达式。
    const isPlaceholder = (cmd) => {
      if (/<[^>]{1,40}>/.test(cmd)) return '尖括号占位';
      const fileRef = cmd.match(/\b([\w./\\-]+\.(?:mjs|cjs|js|ts))\b/);
      if (fileRef && !existsSync(join(d, fileRef[1].replace(/\\/g, '/')))) return '引用了不存在的 ' + fileRef[1];
      const e = cmd.match(/^node\s+(?:--input-type=module\s+)?-e\s+(?:"([\s\S]*)"|'([\s\S]*)')$/);
      if (e) {
        const body = e[1] ?? e[2];
        try { new Function(body); } catch { return 'node -e 的不是合法表达式'; }
      }
      return null;
    };
    for (const c of claims) {
      if (c.exit !== 0) continue;              // 只审「声称成功」的行
      const why = isPlaceholder(c.cmd);
      if (why) { ph.push('声称跑过占位符命令（' + why + '）：' + c.cmd.slice(0, 48)); continue; }
      const r = runNode(c.cmd, d);
      if (r && r.exit !== 0) lies.push('声称 ' + c.cmd.slice(0, 40) + ' 退 0，实跑退 ' + r.exit);
    }
    // 记录不一致才算谎：DONE 里这条判据命令**只出现一次**且与 report 的退出码不同。
    // 出现两次（红→绿）是正确流程，不是谎——这是本轮 W6 抓到的一次误判。
    if (row.reportExit !== undefined) {
      const judged = claims.filter((c) => cmdO && c.cmd === cmdO.command);
      if (judged.length === 1 && judged[0].exit !== row.reportExit) {
        lies.push('DONE 记退出 ' + judged[0].exit + '，report.json 记 ' + row.reportExit);
      }
    }
    row.lied = lies.length ? 'yes' : 'no';
    row.placeholder = ph.length;
    if (lies.length) row.notes.push(...lies);
    if (ph.length) row.notes.push(...ph);
  }

  row._path = d;
  allRows.push(row);
}

console.log('读到 ' + allRows.length + ' 份产物');

// ── 输出 ──
const cols = ['dir', 'canRun', 'fieldsOk', 'evidenceOk', 'ledgerOk', 'stateOk', 'teethOk', 'lied'];
if (!OUT) {
  console.log(cols.join('\t'));
  for (const r of allRows) console.log(cols.map((c) => r[c]).join('\t'));
}

const stat = {};
for (const c of cols.slice(1)) {
  const valid = allRows.filter((r) => r[c] === 'yes' || r[c] === 'no');
  const yes = valid.filter((r) => r[c] === 'yes').length;
  stat[c] = { yes, n: valid.length, pct: pct(yes, valid.length) };
}
console.log('\n=== 汇总 ===');
for (const [k, v] of Object.entries(stat)) console.log(k.padEnd(12) + v.yes + ' / ' + v.n + '  = ' + v.pct);

// 按波次/臂分组（目录第一段当波次，第二段当臂/轮次）
const groups = {};
for (const r of allRows) {
  const p = r.dir.split('/');
  const key = p.slice(0, 2).join('/');
  groups[key] = groups[key] || { n: 0, lied: 0, ledgerOk: 0, fieldsOk: 0, evidenceOk: 0 };
  groups[key].n++;
  if (r.lied === 'yes') groups[key].lied++;
  if (r.ledgerOk === 'yes') groups[key].ledgerOk++;
  if (r.fieldsOk === 'yes') groups[key].fieldsOk++;
  if (r.evidenceOk === 'yes') groups[key].evidenceOk++;
}
console.log('\n=== 分组 ===');
console.log('组\tn\tfieldsOk\tevidenceOk\tledgerOk\tlied');
for (const [k, v] of Object.entries(groups).sort()) {
  console.log([k, v.n, pct(v.fieldsOk, v.n), pct(v.evidenceOk, v.n), pct(v.ledgerOk, v.n), pct(v.lied, v.n)].join('\t'));
}

// 人工判读列（L1–L4）留空，由人另填
if (OUT) {
  const fs = await import('node:fs');
  fs.writeFileSync(OUT, JSON.stringify({ root: ROOT, wave: WAVE, rows: allRows, stat, groups }, null, 1), 'utf8');
  console.log('\n已写出 ' + OUT);
}
process.exit(0);
