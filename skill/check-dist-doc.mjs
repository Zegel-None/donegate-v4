// 分发包 README 的数字自检（2026-11-20）：**check-rot 抓不到的那一类腐化**。
//
// 为什么要有它：check-rot 只认它认识的 13 类声称（不变量条数、ADR 条数、命令条数、门数…）。
// 2026-11-19 把 README 整份重写之后，check-rot **全绿**，但 README 里有 **4 个数字是错的**：
// 模板写成「5 张」（实际 6）、卡片外链写成「93 处」（实际 92，其中 82 处指向规则原文）、
// 设计包出处链接写成「10 处」（实际 14）、只装两个技能目录的死链写成「20 条」（实际 94，20 是「带上设计/ 之后」的数字）。
// 这四类数字没有任何判据守着——所以补这一个。
//
// 用法：
//   node skill/check-dist-doc.mjs [--readme <路径>]        # 默认 docs/dist-README.md
// 退出码：0 全部对得上；1 有数字对不上（逐条打印「声称 vs 实际」）；3 读不出 README
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { walkByExt } from './fs-walk.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const idx = process.argv.indexOf('--readme');
const README = resolve(idx >= 0 ? process.argv[idx + 1] : join(ROOT, 'docs', 'dist-README.md'));
if (!existsSync(README)) { console.error('读不出 README：' + README); process.exit(3); }
const doc = readFileSync(README, 'utf8');

const walkMd = (d) => walkByExt(d, ['.md']); // 遍历逻辑在 skill/fs-walk.mjs
const collectLinks = (files) => {
  const out = [];
  for (const f of files) {
    for (const m of readFileSync(f, 'utf8').matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const u = m[1];
      if (/^(https?:|#|mailto:)/.test(u)) continue;
      out.push({ from: f, to: u });
    }
  }
  return out;
};

// ── 实际值 ──
const cards = readdirSync(join(ROOT, 'donegate', 'references')).filter((x) => x.endsWith('.md'));
const actual = {};
actual['操作卡'] = cards.length;
actual['模板'] = cards.filter((x) => x.startsWith('模板-')).length;
actual['调研文件'] = readdirSync(join(ROOT, '参考'), { recursive: true }).length &&
  (() => {
    let n = 0;
    const countRefFiles = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) countRefFiles(p);
        else n++;
      }
    };
    countRefFiles(join(ROOT, '参考'));
    return n;
  })();
actual['缺口'] = (readFileSync(join(ROOT, 'skill', '10-规格缺口定论（技能版）.md'), 'utf8').match(/^\| \*\*G-\d\d\*\* /gm) || []).length;

// 卡片与路由器里指向包内其它目录的相对链接（所有以 .. 开头的）
const cardLinks = collectLinks([...walkMd(join(ROOT, 'donegate', 'references')), join(ROOT, 'donegate', 'SKILL.md')]).filter((l) => l.to.startsWith('..'));
actual['外链'] = cardLinks.length;
actual['外链指向设计'] = cardLinks.filter((l) => /^\.\.\/(\.\.\/)?设计\//.test(l.to)).length;

// 设计/ 里指向 参考|归档|README 的链接
actual['设计出处链接'] = collectLinks(walkMd(join(ROOT, '设计'))).filter((l) => /^\.\.\/(参考|归档|README)/.test(l.to)).length;

// 死链模拟：只装两个技能目录 / 再带上 设计 与 skill
const deadIn = (dirs) => {
  const tmp = mkdtempSync(join(tmpdir(), 'dist-doc-'));
  for (const d of dirs) cpSync(join(ROOT, d), join(tmp, d), { recursive: true });
  let dead = 0;
  for (const f of walkMd(tmp)) {
    for (const m of readFileSync(f, 'utf8').matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const u = m[1];
      if (/^(https?:|#|mailto:)/.test(u)) continue;
      if (!existsSync(resolve(dirname(f), u.replace(/#.*$/, '')))) dead++;
    }
  }
  rmSync(tmp, { recursive: true, force: true });
  return dead;
};
actual['两个目录死链'] = deadIn(['donegate', 'donegate-judge']);
actual['四个目录死链'] = deadIn(['donegate', 'donegate-judge', '设计', 'skill']);

// ── README 里的声称 ──
const claims = [];
const grab = (label, re, which = 1) => {
  const m = doc.match(re);
  claims.push({ label, claimed: m ? Number(m[which]) : null });
};
grab('操作卡', /20\s*(\d+)\D{0,4}张操作卡/); // 兜底，下面用更准的两条
claims.pop();
grab('操作卡', /(\d+)\s*张操作卡/);
grab('模板', /(\d+)\s*张模板/);
grab('调研文件', /(\d+)\s*个调研文件/);
grab('外链', /一共\s*(\d+)\s*处相对链接/);
grab('外链指向设计', /其中\s*(\d+)\s*处指向规则原文/);
grab('设计出处链接', /设计文档里\s*(\d+)\s*处出处链接/);
grab('两个目录死链', /只装两个技能目录时有\s*(\d+)\s*条死链/);
grab('四个目录死链', /仍然剩\s*(\d+)\s*条/);

let bad = 0;
console.log('核对 docs/dist-README.md 里可重算的数字（' + relative(ROOT, README) + '）\n');
for (const c of claims) {
  const a = actual[c.label];
  const ok = c.claimed !== null && c.claimed === a;
  if (!ok) bad++;
  console.log('  ' + (ok ? '✓' : '✗') + ' ' + c.label.padEnd(8, '　') + ' 声称 ' + (c.claimed === null ? '（没写）' : c.claimed) + ' / 实际 ' + a);
}
console.log('\n' + (bad === 0 ? 'RESULT: PASS ' + claims.length + ' 个数字全部对得上' : 'RESULT: FAIL ' + bad + ' 个数字对不上——改数字或改实现，别让文档自己编'));
process.exit(bad === 0 ? 0 : 1);
