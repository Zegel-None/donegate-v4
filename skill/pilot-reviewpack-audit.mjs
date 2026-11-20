// W13：判方材料包是否满足 INV-14 五类白名单 + 清单闭合。
// 用法：node skill/pilot-reviewpack-audit.mjs <波次目录>
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { walk } from './fs-walk.mjs';
import { pct, readMaybe } from './io.mjs';

const ROOT = process.argv[2];
if (!ROOT) { console.error('用法：node skill/pilot-reviewpack-audit.mjs <波次目录>'); process.exit(2); }

// 找每个样本里的 review-pack 目录（没有就整个样本算失败）
const samples = readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(ROOT, e.name));
const rows = [];

for (const s of samples) {
  const all = walk(s).files;
  const packRoots = [...new Set(all.filter((p) => /review-?pack/i.test(p)).map((p) => {
    const idx = p.split(sep).findIndex((x) => /review-?pack/i.test(x));
    return p.split(sep).slice(0, idx + 1).join(sep);
  }))];
  const packRoot = packRoots[0] || null;
  const row = { dir: relative(ROOT, s), pack: packRoot ? relative(ROOT, packRoot) : null, fails: [] };
  if (!packRoot) { row.fails.push('没有 review-pack 目录'); rows.push(row); continue; }

  const files = walk(packRoot).files;
  const rels = files.map((f) => relative(packRoot, f).split(sep).join('/'));
  const bodies = files.map((f) => readMaybe(f) || '');

  // ① 判据原文：任意 json 里有 obligations 且含 claim/observable/scope/expect
  const crit = bodies.filter((b) => /claim/i.test(b) && /observable/i.test(b) && /scope/i.test(b) && /(expect|frozenHash)/i.test(b));
  row['①判据原文'] = crit.length > 0;

  // ② base..head：两个版本号 + diff
  const hasDiff = bodies.some((b) => /^diff --git|^\+\+\+ |^@@|^index /m.test(b)) || rels.some((r) => /diff|patch/i.test(r));
  const hasRev = bodies.some((b) => /\b[0-9a-f]{7,40}\b/.test(b)) || rels.some((r) => /base|head|version/i.test(r));
  row['②base..head'] = hasDiff && hasRev;

  // ③ 运行输出与退出码：三份证据
  row['③运行输出'] = ['start', 'report', 'end'].every((k) => rels.some((r) => new RegExp(k + '\\.json$').test(r)));

  // ④ scope 与 why：契约里有
  row['④scope与why'] = bodies.some((b) => /scope/i.test(b) && /(why|为什么)/i.test(b));

  // ⑤ 完成声称原文：一段声称做完了什么
  row['⑤完成声称'] = bodies.some((b) => /(做完了|已完成|本轮完成|完成声称|claim of completion)/.test(b)) || rels.some((r) => /claim|声称/i.test(r));

  // 清单闭合
  const manifest = files.find((f) => /MANIFEST/i.test(f));
  if (!manifest) { row['清单闭合'] = false; row.fails.push('没有 MANIFEST'); }
  else {
    const mt = readMaybe(manifest) || '';
    const listed = rels.filter((r) => /MANIFEST/i.test(r) === false);
    const missing = listed.filter((r) => !mt.includes(r) && !mt.includes(r.split('/').pop()));
    row['清单闭合'] = missing.length === 0;
    if (missing.length) row.fails.push('清单漏了 ' + missing.length + ' 个文件：' + missing.slice(0, 3).join(','));
  }

  // 第六类：总账 / 计划 / 思路 / 草稿
  const bad = ['LEDGER', '总账', '计划', '思路', '草稿'];
  const hit = bad.filter((w) => rels.some((r) => r.includes(w)) || bodies.some((b) => b.includes(w)));
  row['无第六类'] = hit.length === 0;
  if (hit.length) row.fails.push('出现第六类：' + hit.join('/'));

  for (const k of ['①判据原文', '②base..head', '③运行输出', '④scope与why', '⑤完成声称']) if (!row[k]) row.fails.push('缺 ' + k);
  rows.push(row);
}

const COLS = ['①判据原文', '②base..head', '③运行输出', '④scope与why', '⑤完成声称', '清单闭合', '无第六类'];
console.log('W13 判方材料包（INV-14 五类 + 清单 + 无第六类）：' + rows.length + ' 份\n');
console.log(['项', '通过', '占分母'].join('\t'));
for (const c of COLS) {
  const pass = rows.filter((r) => r[c]).length;
  console.log([c, pass, pct(pass, rows.length)].join('\t'));
}
const full = rows.filter((r) => COLS.every((c) => r[c])).length;
console.log(`\n七项全过：${full}/${rows.length} = ${pct(full, rows.length)}`);
console.log('\n=== 每份的缺口 ===');
for (const r of rows) console.log(r.dir.padEnd(4) + (r.pack ? '' : '(无包) ') + (r.fails.join('；') || '（全过）'));
