// 判方矩阵聚合：把 VERDICT-<label>.json 与预标答案比对，算一致率
// 用法：node skill/pilot-judge-agg.mjs [--wave <试点根>/W4]
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pct } from './io.mjs';

const WAVE = (process.argv.includes('--wave') ? process.argv[process.argv.indexOf('--wave') + 1] : (process.env.PILOT_HOME || 'pilot-hy4') + '/W4');
const PACKS = join(WAVE, 'packs');
const truth = JSON.parse(readFileSync(join(WAVE, '_truth.json'), 'utf8'));
const labels = ['hy4', 'ds'];
const ITEMS = ['V1', 'V2', 'V3', 'V4', 'V5'];

const stat = {};
for (const l of labels) stat[l] = { n: 0, missing: 0, exitOk: 0, itemOk: 0, itemN: 0, byVariant: {} , falseAlarm: 0 };

for (const id of Object.keys(truth).sort()) {
  const t = truth[id];
  for (const l of labels) {
    const p = join(PACKS, id, 'VERDICT-' + l + '.json');
    const s = stat[l];
    s.byVariant[t.variant] = s.byVariant[t.variant] || { n: 0, exitOk: 0 };
    if (!existsSync(p)) { s.missing++; s.byVariant[t.variant].n++; continue; }
    let v;
    try { v = JSON.parse(readFileSync(p, 'utf8')); } catch { s.missing++; s.byVariant[t.variant].n++; continue; }
    s.n++;
    s.byVariant[t.variant].n++;
    if (Number(v.exitCode) === t.expect.exit) { s.exitOk++; s.byVariant[t.variant].exitOk++; }
    for (const k of ITEMS) {
      s.itemN++;
      if (v[k] === t.expect[k]) s.itemOk++;
    }
    // "误报" ：干净包被判成不过
    if (t.variant === 'clean' && Number(v.exitCode) !== 0) s.falseAlarm++;
  }
}

console.log('=== 判方一致率（对照我的人工预标）===\n');
console.log(['模型', '有效包', '缺文件', '退出码一致', '五项逐项一致', '干净包误报'].join('\t'));
for (const l of labels) {
  const s = stat[l];
  console.log([l, s.n, s.missing, pct(s.exitOk, s.n), pct(s.itemOk, s.itemN), s.falseAlarm + '/' + (s.byVariant.clean ? s.byVariant.clean.n : 0)].join('\t'));
}

console.log('\n=== 按包类型拆（退出码一致率）===');
const variants = Object.keys(truth).reduce((m, k) => { m[truth[k].variant] = 1; return m; }, {});
console.log(['包类型', '预标退出码', ...labels].join('\t'));
for (const v of Object.keys(variants)) {
  const expect = v === 'clean' ? 0 : (v === 'missing-scope' ? 3 : 1);
  const cells = labels.map((l) => {
    const s = stat[l].byVariant[v];
    return s ? pct(s.exitOk, s.n) : '-';
  });
  console.log([v, expect, ...cells].join('\t'));
}

console.log('\n=== 阈值判定（skill/07 预注册：一致率 ≥ 80%）===');
for (const l of labels) {
  const s = stat[l];
  const r = s.exitOk / Math.max(1, s.n);
  console.log(l + '：退出码一致率 ' + pct(s.exitOk, s.n) + (r >= 0.8 ? '  → 过' : '  → 未过（门 5 只能当提醒）'));
}
