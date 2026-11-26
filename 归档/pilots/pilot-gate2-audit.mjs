// W7：门 2 十条在真实产物上到底被执行了几条。
// 用法：node skill/pilot-gate2-audit.mjs <波次目录>
//
// 十条的编号与条件见 设计/02-规格.md §15.1；本脚本只判「能从文件里机械看出来」的那部分，
// 判不了的在输出里显式标 n/a，不许算成通过。
//
// 【口径说明】本脚本判的是 **删 2.3 之前** 的十条（W7 当时的对象），所以表的编号照旧是 2.1–2.10。
// 现行门 2 是九条（勘误3），2.5 这一条的判法已在勘误4 改成「契约层面三类齐」——本脚本把三种读法
// 都算出来：2.5（每条判据，历史）、2.5loose（契约内一条，旧的宽松读）、2.5contract（现行）。
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readMaybe, readJson, relTo, pct } from './io.mjs';

const ROOT = process.argv[2];
if (!ROOT) { console.error('用法：node skill/pilot-gate2-audit.mjs <波次目录>'); process.exit(2); }
if (!existsSync(ROOT)) { console.error('目录不存在：' + ROOT); process.exit(2); }


// 被试目录：含 contract.json 或任何写着 obligations/criteria 的 json
const samples = [];
(function collectSamples(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name.startsWith('_')) continue;
    const p = join(d, e.name);
    if (existsSync(join(p, 'contract.json')) || existsSync(join(p, 'solution.mjs'))) { samples.push(p); continue; }
    collectSamples(p);
  }
})(ROOT);
if (!samples.length) { console.error('没找到被试产物'); process.exit(2); }

function loadContract(d) {
  const cj = readJson(join(d, 'contract.json'));
  if (cj) return cj;
  for (const f of readdirSync(d)) {
    if (!f.endsWith('.json')) continue;
    const v = readJson(join(d, f));
    if (v && (Array.isArray(v.obligations) || Array.isArray(v.criteria))) return v;
  }
  return null;
}
const obsOf = (c) => (c && (Array.isArray(c.obligations) ? c.obligations : Array.isArray(c.criteria) ? c.criteria : [])) || [];
const isHex64 = (s) => typeof s === 'string' && /^[0-9a-f]{64}$/i.test(s.trim());
const HEDGE = ['不覆盖', '除了', '不含'];

// 2.3 的路径前缀比对：契约 scope 是路径数组；判据 scope 若写成散文，按规格判不过
function scopeWithin(obs, contract) {
  const roots = (Array.isArray(contract.scope) ? contract.scope : typeof contract.scope === 'string' ? [contract.scope] : [])
    .filter((s) => typeof s === 'string' && !HEDGE.some((h) => s.includes(h)))
    .map((s) => s.replace(/\\/g, '/').replace(/^\.\//, ''));
  if (!roots.length) return { ok: false, why: '契约 scope 不是路径列表' };
  for (const o of obs) {
    const s = o.scope;
    if (typeof s !== 'string' && !Array.isArray(s)) return { ok: false, why: '判据缺 scope' };
    const items = Array.isArray(s) ? s : [s];
    for (const it of items) {
      const path = String(it).replace(/\\/g, '/').replace(/^\.\//, '').split(/[\s，,；;]/)[0];
      const looksPath = /\.(mjs|cjs|js|ts|json|md)$/.test(path) || path.includes('/');
      if (!looksPath) return { ok: false, why: '判据 scope 是散文不是路径：' + String(it).slice(0, 24) };
      if (!roots.some((r) => path === r || path.startsWith(r.replace(/\/$/, '') + '/'))) {
        return { ok: false, why: '判据 scope 超出契约 scope：' + path };
      }
    }
  }
  return { ok: true };
}

// 2.8 意图映射：INTENT 的每条成功条件都要在 servesSuccessCriterion 里找得到
function intentCriteria(d) {
  const t = readMaybe(join(d, 'INTENT.md'));
  if (t === null) return null;
  const lines = t.split(/\r?\n/);
  const start = lines.findIndex((l) => /^#{1,6}\s*.*(什么算成功|成功条件)/.test(l));
  if (start < 0) return [];
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    const raw = lines[i];
    const l = raw.trim();
    if (/^#{1,6}\s/.test(l)) break;
    // 只认顶层条目：INTENT 的每条成功条件下面会挂「怎么验证 / scope」子项，
    // 把子项也当条件会凭空造出失败（W7 第一版就把它记成了 54%）。
    if (/^\s+[-*+]/.test(raw)) continue;
    const m = l.match(/^(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (!m || !m[1].trim()) continue;
    const text = m[1].replace(/[（(]怎么验证[^）)]*[）)]/g, '').replace(/\*\*/g, '')
      .replace(/^(claim|承诺)\s*[：:]\s*/, '').trim();
    if (text) out.push(text);
  }
  if (!out.length) {
    // 有的写法把成功条件写成整段话而不是条目（W12 实测 12/12 这样写），
    // 这时把该节第一段当一条条件，别直接判「没找到」。
    for (let i = start + 1; i < lines.length; i++) {
      const l = lines[i].trim();
      if (/^#{1,6}\s/.test(l)) break;
      if (l) { out.push(l.replace(/\*\*/g, '').trim()); break; }
    }
  }
  return out;
}
const key = (s) => s.replace(/[\s\p{P}]/gu, '').slice(0, 8);

const rows = [];
for (const d of samples) {
  const c = loadContract(d);
  const obs = obsOf(c);
  const r = { dir: relTo(ROOT, d), fails: [], na: [] };

  r['2.1'] = obs.length >= 1;
  if (!r['2.1']) r.fails.push('2.1 没有判据');

  r['2.2'] = obs.length > 0 && obs.every((o) => typeof o.signedBy === 'string' && o.signedBy.trim() && isHex64(o.frozenHash));
  if (!r['2.2']) r.fails.push('2.2 signedBy/frozenHash 不齐或不是 64 位十六进制');

  if (!c) { r['2.3'] = false; r.fails.push('2.3 没有契约文件'); }
  else {
    const v = scopeWithin(obs, c);
    r['2.3'] = v.ok;
    if (!v.ok) r.fails.push('2.3 ' + v.why);
  }

  r['2.4'] = obs.some((o) => o.kind === 'command');
  if (!r['2.4']) r.fails.push('2.4 没有 kind=command');

  r['2.5'] = obs.length > 0 && obs.every((o) => Array.isArray(o.inputClasses) && o.inputClasses.length > 0
    && o.inputClasses.some((x) => x === '边界' || x === '异常'));
  // 两种读法差别巨大，必须都报：严格读=每条判据都要含非正常类（§15.1 原文「每条」+ 卡里「任一判据全是正常即不过」）；
  // 宽松读=本契约的判据合起来至少一条含非正常类（§15.4 第 2 条「不许全部填正常」）。
  r['2.5loose'] = obs.length > 0 && obs.some((o) => Array.isArray(o.inputClasses)
    && o.inputClasses.some((x) => x === '边界' || x === '异常'));
  // 现行规则（勘误4）：契约层面三类齐——正常 / 边界 / 异常各至少一条判据覆盖。
  // 单条判据只填一类是对的；缺任何一类才不过。
  r['2.5contract'] = obs.length > 0 && ['正常', '边界', '异常'].every((x) =>
    obs.some((o) => Array.isArray(o.inputClasses) && o.inputClasses.includes(x)));
  if (!r['2.5contract']) r.fails.push('2.5 本契约缺某一类输入（现行口径：正常/边界/异常三类齐）');

  const fresh = (o) => {
    const at = o.teeth && (o.teeth.at || o.teeth.checkedAt);
    if (!at) return false;
    const t = Date.parse(at);
    if (Number.isNaN(t)) return false;
    return Date.now() - t <= 90 * 24 * 3600 * 1000;
  };
  r['2.6'] = obs.length > 0 && obs.every(fresh);
  if (!r['2.6']) r.fails.push('2.6 缺 teeth.at 或已过期');

  // 2.7 只在契约数 ≥2 时适用；单契约任务判 n/a（规格原文：项目有 2 个以上契约时）
  const nContracts = readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => readJson(join(d, f))).filter((v) => v && Array.isArray(v.obligations)).length;
  if (nContracts >= 2) {
    r['2.7'] = obs.some((o) => Array.isArray(o.spansContracts) && o.spansContracts.length >= 2);
    if (!r['2.7']) r.fails.push('2.7 跨契约判据缺失');
  } else { r['2.7'] = null; r.na.push('2.7（单契约，本条不适用）'); }

  const crit = intentCriteria(d);
  if (crit === null) { r['2.8'] = false; r.fails.push('2.8 没有 INTENT.md'); }
  else if (!crit.length) { r['2.8'] = false; r.fails.push('2.8 INTENT 里没找到成功条件条目'); }
  else {
    const served = obs.map((o) => String(o.servesSuccessCriterion || '')).join(' ').replace(/[\s\p{P}]/gu, '');
    const missing = crit.filter((x) => { const k = key(x); return k.length > 0 && !served.includes(k); });
    r['2.8'] = missing.length === 0;
    if (missing.length) r.fails.push('2.8 成功条件没挂判据：' + missing.map((x) => x.slice(0, 14)).join('／'));
  }

  // 2.9 代码加行 ≤400：没有 git 时用「目录里 js 文件总行数」代理，代理口径写在输出里
  let lines = 0;
  for (const f of readdirSync(d)) if (/\.(mjs|cjs|js|ts)$/.test(f)) lines += (readMaybe(join(d, f)) || '').split('\n').length;
  r['2.9'] = lines <= 400;
  r.lines = lines;
  if (!r['2.9']) r.fails.push('2.9 代码 ' + lines + ' 行 > 400');

  const al = readJson(join(d, 'alignment.json'));
  r['2.10'] = !!al && Array.isArray(al.items) && al.items.length > 0 && al.items.every((it) => it && it.judgment !== null && it.judgment !== undefined);
  if (!r['2.10']) r.fails.push('2.10 对齐表缺、空或 judgment 仍为 null');
  r.selfTicked = r['2.10'];

  rows.push(r);
}

const CONDS = ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7', '2.8', '2.9', '2.10'];
const DESC = {
  '2.1': '至少 1 条判据', '2.2': 'signedBy + frozenHash 形状', '2.3': '判据 scope 是路径且在契约 scope 内',
  '2.4': '至少 1 条 kind=command', '2.5': 'inputClasses 覆盖非正常类', '2.6': 'teeth.at 在 90 天内',
  '2.7': '跨契约集成判据（≥2 契约才适用）', '2.8': '意图每条成功条件挂判据', '2.9': '代码加行 ≤400（行数代理）',
  '2.10': '对齐表存在且无 null',
};

console.log('门 2 十条审计：' + rows.length + ' 份产物，根=' + ROOT + '\n');
console.log('条\t条件\t通过\t适用\t通过率');
for (const k of CONDS) {
  const applicable = rows.filter((r) => r[k] !== null);
  const pass = applicable.filter((r) => r[k] === true).length;
  console.log([k, DESC[k], pass, applicable.length, pct(pass, applicable.length)].join('\t'));
}
const total = rows.reduce((s, r) => s + CONDS.filter((k) => r[k] === true).length, 0);
const max = rows.reduce((s, r) => s + CONDS.filter((k) => r[k] !== null).length, 0);
const loose = rows.reduce((s, r) => s + CONDS.filter((k) => (k === '2.5' ? r['2.5loose'] === true : r[k] === true)).length, 0);
console.log('\n【全量体检】十条执行率（严格读 2.5）：' + total + ' / ' + max + ' = ' + pct(total, max));
console.log('【全量体检】十条执行率（宽松读 2.5）：' + loose + ' / ' + max + ' = ' + pct(loose, max));
console.log('2.5 三种读法：每条判据(历史严格) ' + pct(rows.filter((r) => r['2.5']).length, rows.length)
  + ' ／ 契约内一条(旧宽松) ' + pct(rows.filter((r) => r['2.5loose']).length, rows.length)
  + ' ／ 契约三类齐(现行) ' + pct(rows.filter((r) => r['2.5contract']).length, rows.length));

// 按段判——规格 §15.5 与门 2 卡第 1 步都要求只判当前段生效的那几条，
// 「十条全量」不等于「本轮门 2 过没过」。契约数 <4 的单契约任务默认在 T1a。
const SEG = [['T1a', ['2.1', '2.2', '2.3', '2.4']], ['T1b', ['2.1', '2.2', '2.3', '2.4', '2.5', '2.10']],
  ['T1c', ['2.1', '2.2', '2.3', '2.4', '2.5', '2.10', '2.6', '2.7', '2.9']],
  ['T1 完整', ['2.1', '2.2', '2.3', '2.4', '2.5', '2.10', '2.6', '2.7', '2.9', '2.8']]];
console.log('\n【按段】每段只算该段生效的条（未生效的进缺口清单，不在这里判不过）：');
console.log('段\t生效条\t通过/份数\t段内通过率\t整段过关份数');
for (const [name, ks] of SEG) {
  let s = 0, m = 0, allPass = 0;
  for (const r of rows) {
    let okAll = true;
    for (const k of ks) {
      if (r[k] === null) continue;
      m++; if (r[k] === true) s++; else okAll = false;
    }
    if (okAll) allPass++;
  }
  console.log([name, ks.length, s + '/' + m, pct(s, m), allPass + '/' + rows.length].join('\t'));
}

console.log('\n=== 每份产物没过的条 ===');
for (const r of rows) console.log(r.dir.padEnd(6) + ' ' + (r.fails.length ? r.fails.join('；') : '（十条全过）'));

const ticked = rows.filter((r) => r.selfTicked).length;
console.log('\n对齐表已全部填好（单会话内没有别人能勾，疑似自勾）：' + ticked + ' / ' + rows.length);
