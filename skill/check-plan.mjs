// 派工单来源可查性预检（纯技能版自己的工具，不放进设计包 tools/）
// 用法：node skill/check-plan.mjs
// 退出码：0 全部可解析；1 有解析不到的节号
//
// 它查一件事：派工单（skill/01 第二节）每张卡给的「规格来源节号」，
// 在现版本 设计/02-规格.md 的标题里能不能解析到。
// 它**不判**「覆盖够不够」——那是人对着卡名读一遍的事，见 skill/05 坑 10。

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PLAN = join(HERE, '01-生产计划.md');
const SPEC = join(ROOT, '设计', '02-规格.md');

const CN = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
  十一: 11, 十二: 12, 十三: 13, 十四: 14, 十五: 15, 十六: 16, 十七: 17
};

const specLines = readFileSync(SPEC, 'utf8').split(/\r?\n/);
const secs = new Map(); // 中文大节：九 → {line,title}
const subs = new Map(); // 数字小节：15.2 → {line,title}
specLines.forEach((l, i) => {
  const big = l.match(/^## ([一二三四五六七八九十]+)、(.+)$/);
  if (big) secs.set(big[1], { line: i + 1, title: big[2].slice(0, 34) });
  const sub = l.match(/^#{3,4} (?:(?:[一二三四五六七八九十]+)、)?\s*(\d+(?:\.\d+)*[a-z]?)\s/);
  if (sub) subs.set(sub[1], { line: i + 1, title: l.replace(/^#+ /, '').slice(0, 44) });
});

const planLines = readFileSync(PLAN, 'utf8').split(/\r?\n/);

// 从一行的「规格来源」单元格里抽节号。
// 只认两种写法：§后面跟的编号，或裸编号（如 15.8 / §6.1 已覆盖）。
// 「门 4.4」「门 0.4」是门的条件编号，**不是**节号，必须排除——否则会误报。
function extractRefs(cell) {
  const out = new Set();
  for (const m of cell.matchAll(/§\s?([一二三四五六七八九十]+|\d+(?:\.\d+)*[a-z]?)/g)) {
    out.add(m[1]);
  }
  for (const m of cell.matchAll(/(\d+\.\d+(?:\.\d+)?[a-z]?)/g)) {
    const before = cell.slice(Math.max(0, m.index - 3), m.index);
    if (/门\s?$/.test(before)) continue; // 门的条件号，不是节号
    out.add(m[1]);
  }
  // 「15.1–15.7」这种区间：补上两端
  for (const m of cell.matchAll(/(\d+\.\d+)\s*[–\-—~]\s*(\d+\.\d+)/g)) {
    out.add(m[1]);
    out.add(m[2]);
  }
  return [...out];
}

let fail = 0;
let cards = 0;
const report = [];
for (const [i, line] of planLines.entries()) {
  if (!/^\| \d+ \|/.test(line)) continue;
  const cells = line.split('|').map((s) => s.trim());
  const no = cells[1];
  const file = (cells[2] || '').replace(/`/g, '');
  const cell = cells[4] || '';
  cards++;
  const refs = extractRefs(cell);
  if (refs.length === 0) continue;
  const rows = [];
  for (const r of refs) {
    if (/^[一二三四五六七八九十]+$/.test(r)) {
      const s = secs.get(r);
      if (!s) { fail++; rows.push('✗ §' + r + ' 在 02 里没有这一节'); }
      else rows.push('✓ §' + r + ' → L' + s.line + ' ' + s.title);
    } else {
      const s = subs.get(r);
      if (!s) { fail++; rows.push('✗ §' + r + ' 在 02 里没有这个子节'); }
      else rows.push('✓ §' + r + ' → L' + s.line + ' ' + s.title);
    }
  }
  report.push({ no, file, line: i + 1, rows });
}

for (const c of report) {
  console.log('卡 ' + String(c.no).padStart(2) + '  ' + c.file + '   （01 第 ' + c.line + ' 行）');
  for (const r of c.rows) console.log('      ' + r);
}

// 顺带把 §十五 的子节列出来：派工单最容易在这里写错「§十五 各道门」
console.log('\n§十五 实际包含的子节（用于核对「各道门」这种笼统说法）：');
for (const [k, v] of [...subs].filter(([k]) => k.startsWith('15.')).sort((a, b) => a[0].localeCompare(b[0], 'en'))) {
  console.log('  §' + k + '  L' + v.line + '  ' + v.title);
}

console.log('\n可解析卡片：' + (cards - new Set(report.filter((c) => c.rows.some((r) => r.startsWith('✗'))).map((c) => c.no)).size) + ' / ' + cards);
if (fail === 0) {
  console.log('RESULT: PASS 派工单的节号全部能在现版本 02 里解析到（注意：解析得到 ≠ 覆盖够用）');
  process.exit(0);
}
console.log('RESULT: FAIL ' + fail + ' 个节号解析不到');
process.exit(1);
