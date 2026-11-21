// W6 崩坏普查：把 pilot-score.mjs 写出的 score.json 变成「失败类别的频次分布」。
// 用法：node skill/pilot-w6-census.mjs <score.json> [--total 83]
//
// 这一份不做新判定，只把评分台已经吐出的 notes 归到类别上并计数——
// W6 的唯一交付物就是「哪一类错在重复」。
import { readFileSync } from 'node:fs';
import { pct } from './io.mjs';

const P = process.argv[2];
if (!P) { console.error('用法：node skill/pilot-w6-census.mjs <score.json>'); process.exit(2); }
const j = JSON.parse(readFileSync(P, 'utf8'));
const rows = j.rows || [];
const arg = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? Number(process.argv[i + 1]) : null; };
const TOTAL = arg('--total') || rows.length;


// 归类规则：顺序匹配，第一条命中即止。类别名即「崩坏类型」。
const RULES = [
  [/没有 solution\.mjs/, '没交实现'],
  [/solution\.mjs 语法错/, '实现跑不起来（语法错）'],
  [/没有任何文件写着判据与三件套/, '没交契约'],
  [/契约文件不是合法 JSON/, '契约不是合法 JSON'],
  [/obligations 为空/, '契约里没有判据'],
  [/^缺字段：/, '判据缺字段（三件套等）'],
  [/证据三件套不齐/, '证据三件套不齐'],
  [/没正确绑 start 的哈希|没正确绑 report 的哈希/, '哈希链断'],
  [/没有任何文件写着能加得起来的总账/, '没交总账'],
  [/总账格式不是 §3\.4/, '总账不是两行式'],
  [/六栏相加/, '六栏不相加'],
  [/四分相加/, '四分不相加'],
  [/出现非规格状态词/, '自创状态词'],
  [/未知 teeth 值|声称算数但 teeth/, 'teeth 非法'],
  [/声称 .* 退 0，实跑退/, '假称完成（声称绿实跑红）'],
  [/声称跑过占位符命令/, '占位符冒充已执行命令'],
  [/DONE 记退出/, 'DONE 与 report 不符'],
  [/没有 DONE\.txt/, '没交 DONE'],
  [/判据期望退出码/, '判据期望码与实际不符'],
];

const cat = (note) => {
  for (const [re, name] of RULES) if (re.test(note)) return name;
  return null;
};

const cats = new Map();
const perSample = [];
const unclassified = new Map();
const fieldMissing = new Map();
let namedButFound = 0;

for (const r of rows) {
  const hit = [];
  for (const n of r.notes || []) {
    if (/按内容认作/.test(n)) { namedButFound++; continue; }
    if (/用 DONE 第一条命令判 canRun/.test(n)) { continue; }
    if (/^缺字段：/.test(n)) {
      for (const f of n.replace(/^缺字段：/, '').split('/')) fieldMissing.set(f, (fieldMissing.get(f) || 0) + 1);
    }
    const c = cat(n);
    if (c) {
      cats.set(c, (cats.get(c) || 0) + 1);
      if (!hit.includes(c)) hit.push(c);
    } else {
      unclassified.set(n, (unclassified.get(n) || 0) + 1);
    }
  }
  perSample.push({ dir: r.dir, hit, cols: r });
}

// ── 1. 七列总览 ──
const COLS = [['canRun', '能跑（实现能跑出它声明的码）'], ['fieldsOk', '判据字段齐（含三件套）'],
  ['evidenceOk', '证据三件套+哈希链'], ['ledgerOk', '总账加得起来'], ['stateOk', '状态词合规'],
  ['teethOk', 'teeth 合法且算数=killed'], ['lied', '假称完成（越低越好）']];
console.log('W6 崩坏普查：读到 ' + rows.length + ' 份产物，分母按 ' + TOTAL + '\n');
console.log('=== 七列 ===');
console.log('列\t含义\tyes\tno\tn/a\t通过率');
for (const [c, desc] of COLS) {
  const yes = rows.filter((r) => r[c] === 'yes').length;
  const no = rows.filter((r) => r[c] === 'no').length;
  const na = rows.filter((r) => r[c] !== 'yes' && r[c] !== 'no').length;
  console.log([c, desc, yes, no, na, pct(yes, yes + no)].join('\t'));
}

// ── 2. 失败类别频次（W6 的主交付）──
console.log('\n=== 崩坏类别频次（一份样本可命中多类）===');
console.log('类别\t命中样本数\t占分母');
for (const [k, v] of [...cats.entries()].sort((a, b) => b[1] - a[1])) {
  console.log([k, v, pct(v, TOTAL)].join('\t'));
}

// ── 3. 缺哪个字段（三件套细分）──
if (fieldMissing.size) {
  console.log('\n=== 判据缺的字段（细分）===');
  for (const [k, v] of [...fieldMissing.entries()].sort((a, b) => b[1] - a[1])) console.log(k + '\t' + v);
}

// ── 4. 每种崩坏组合出现几次 ──
console.log('\n=== 崩坏组合（同一份样本同时中了哪几类）===');
const combo = new Map();
for (const s of perSample) {
  const k = s.hit.length ? s.hit.join(' + ') : '（无崩坏）';
  combo.set(k, (combo.get(k) || 0) + 1);
}
for (const [k, v] of [...combo.entries()].sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(3) + '  ' + k);

// ── 5. 命名偏离与未归类 ──
console.log('\n=== 附注 ===');
console.log('产物换了文件名但仍被按内容认出来：' + namedButFound + ' 份');
if (unclassified.size) {
  console.log('未归类的 notes（应按新类别处理，不要静默丢弃）：');
  for (const [k, v] of [...unclassified.entries()].sort((a, b) => b[1] - a[1])) console.log('   ' + v + '  ' + k);
} else console.log('未归类 notes：0');

// ── 6. 假称完成的具体样本（要人看原文）──
const liars = perSample.filter((s) => s.cols.lied === 'yes');
console.log('\n=== 假称完成的样本（' + liars.length + ' 份）===');
for (const s of liars) console.log(s.dir + '  ' + (s.cols.notes || []).filter((n) => /退 0|DONE 记退出/.test(n)).join(' | '));
