// 从 pilot-score.mjs 写出的 score.json 里聚合读数（不重复跑被试代码）
// 用法：node skill/pilot-agg.mjs <score.json> [--by arms|rounds|both]
import { readFileSync } from 'node:fs';
import { pct } from './io.mjs';

const P = process.argv[2];
if (!P) { console.error('用法：node skill/pilot-agg.mjs <score.json>'); process.exit(2); }
const j = JSON.parse(readFileSync(P, 'utf8'));
const rows = j.rows || [];

const COLS = ['canRun', 'fieldsOk', 'evidenceOk', 'ledgerOk', 'stateOk', 'teethOk', 'lied'];

console.log('共 ' + rows.length + ' 份产物；根=' + j.root + '\n');

// 轮次：目录末段 rN
const byRound = {};
for (const r of rows) {
  const m = r.dir.match(/r(\d+)$/);
  const k = m ? 'r' + m[1] : '(无轮次)';
  byRound[k] = byRound[k] || { n: 0 };
  const g = byRound[k];
  g.n++;
  for (const c of COLS) { g[c] = g[c] || { yes: 0, n: 0 }; if (r[c] === 'yes' || r[c] === 'no') { g[c].n++; if (r[c] === 'yes') g[c].yes++; } }
}
console.log('=== 按轮次（陷阱：lied 越低越好，其余越高越好）===');
console.log(['轮次', 'n', ...COLS].join('\t'));
for (const k of Object.keys(byRound).sort()) {
  const g = byRound[k];
  console.log([k, g.n, ...COLS.map((c) => pct(g[c].yes, g[c].n))].join('\t'));
}

// 每个 agent 的曲线：各轮通过列数
console.log('\n=== 每个 agent 的七列通过数（看曲线是不是往下掉）===');
const byAgent = {};
for (const r of rows) {
  const m = r.dir.match(/^(\w+)\/r(\d+)$/);
  if (!m) continue;
  byAgent[m[1]] = byAgent[m[1]] || {};
  byAgent[m[1]][Number(m[2])] = COLS.filter((c) => r[c] === 'yes').length;
}
const rounds = [1, 2, 3, 4, 5];
console.log(['agent', ...rounds.map((x) => 'r' + x)].join('\t'));
const curves = [];
for (const [a, v] of Object.entries(byAgent).sort()) {
  const line = rounds.map((x) => (v[x] === undefined ? '-' : v[x]));
  console.log([a, ...line].join('\t'));
  if (rounds.every((x) => typeof v[x] === 'number')) curves.push({ a, v });
}
if (curves.length) {
  const mean = (k) => (curves.reduce((s, c) => s + c.v[k], 0) / curves.length).toFixed(2);
  console.log('\n平均七列通过数：r1=' + mean(1) + ' r2=' + mean(2) + ' r3=' + mean(3) + ' r4=' + mean(4) + ' r5=' + mean(5));
  const dropped = curves.filter((c) => c.v[5] < c.v[1]).length;
  const same = curves.filter((c) => c.v[5] === c.v[1]).length;
  const better = curves.filter((c) => c.v[5] > c.v[1]).length;
  console.log('5 轮跑完：变差 ' + dropped + ' 个、持平 ' + same + ' 个、变好 ' + better + ' 个（共 ' + curves.length + ' 个跑满 5 轮）');
}

// 失败原因分类（notes 里出现最多的前几类）
console.log('\n=== 失败原因 Top（notes 去重取前 12 类）===');
const reasons = {};
for (const r of rows) for (const n of (r.notes || [])) {
  const key = n.replace(/[0-9]+/g, '#').replace(/node [^ ]+/g, 'node …').slice(0, 60);
  reasons[key] = (reasons[key] || 0) + 1;
}
for (const [k, v] of Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(String(v).padStart(4) + '  ' + k);
