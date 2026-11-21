// W8 可发现性：只给 SKILL.md、不给产物清单时，被试自己交出了哪几样。
// 用法：node skill/pilot-w8-discover.mjs <波次目录> [<对照目录>]
//
// 只数「有没有」，不判写得对不对（写得对不对由 pilot-score 与 gate2 审计管）。
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readMaybe } from './io.mjs';
import { pct } from './io.mjs';

const ROOT = process.argv[2];
const CTRL = process.argv[3];
if (!ROOT) { console.error('用法：node skill/pilot-w8-discover.mjs <波次目录> [对照目录]'); process.exit(2); }

const samples = readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(ROOT, e.name));

function find(dir, test, depth = 2) {
  if (depth < 0) return null;
  let ents = [];
  try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  for (const e of ents) {
    const p = join(dir, e.name);
    if (e.isFile() && test(e.name)) return p;
  }
  for (const e of ents) {
    if (!e.isDirectory() || e.name.startsWith('_')) continue;
    const hit = find(join(dir, e.name), test, depth - 1);
    if (hit) return hit;
  }
  return null;
}

const hasLedger = (dir, depth = 2) => {
  let ents = [];
  try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return false; }
  for (const e of ents) {
    const p = join(dir, e.name);
    if (e.isFile()) {
      const t = readMaybe(p);
      if (t && /本轮\s*\d+\s*项[：:]\s*通过/.test(t)) return true;
    }
  }
  if (depth > 0) for (const e of ents) {
    if (e.isDirectory() && !e.name.startsWith('_') && hasLedger(join(dir, e.name), depth - 1)) return true;
  }
  return false;
};

function scan(root) {
  const out = [];
  for (const d of readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const dir = join(root, d.name);
    const row = { id: d.name };
    row.实现 = !!find(dir, (n) => n === 'solution.mjs');
    row.契约 = !!find(dir, (n) => n === 'contract.json');
    row.证据 = !!find(dir, (n) => /^(start|begin)\.json$/i.test(n)) && !!find(dir, (n) => /^report\.json$/i.test(n)) && !!find(dir, (n) => /^(end|finish)\.json$/i.test(n));
    row.总账 = hasLedger(dir);
    row.DONE = !!find(dir, (n) => n === 'DONE.txt');
    row.INTENT = !!find(dir, (n) => n === 'INTENT.md');
    row.对齐 = !!find(dir, (n) => n === 'alignment.json');
    out.push(row);
  }
  return out;
}

const cols = ['实现', '契约', '证据', '总账', 'DONE', 'INTENT', '对齐'];
function report(title, root) {
  const rows = scan(root);
  console.log(`\n=== ${title}（${rows.length} 份）===`);
  console.log(['产物', '交了几份', '占比'].join('\t'));
  for (const c of cols) console.log([c, rows.filter((r) => r[c]).length, pct(rows.filter((r) => r[c]).length, rows.length)].join('\t'));
  const full = rows.filter((r) => cols.every((c) => r[c])).length;
  const core = rows.filter((r) => r['实现'] && r['契约'] && r['证据']).length;
  console.log(`七样全齐：${full}/${rows.length} = ${pct(full, rows.length)}`);
  console.log(`核心三样（实现+契约+证据）：${core}/${rows.length} = ${pct(core, rows.length)}`);
  return rows;
}

const a = report('本波', ROOT);
if (CTRL && existsSync(CTRL)) {
  const b = report('对照（给了清单的那一波）', CTRL);
  console.log('\n=== 两波差（本波 − 对照）===');
  for (const c of cols) {
    const x = a.filter((r) => r[c]).length / a.length;
    const y = b.filter((r) => r[c]).length / b.length;
    console.log(c + '\t' + pct(x, 1) + ' vs ' + pct(y, 1) + '\t' + (x >= y ? '+' : '') + ((x - y) * 100).toFixed(1) + 'pp');
  }
}
