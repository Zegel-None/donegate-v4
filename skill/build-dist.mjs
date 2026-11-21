// 打分发包：把「两个 skill + 规则原文 + 自检脚本 + 卡片唯一点名引用的管理文档」装成一个
// 相对位置与仓库一致的目录。**为什么要保持相对位置**：卡片里 87 处引用 `../../设计/…`、
// 1 处引用 `../../skill/10-…`，路径是写死的；换个布局就得改写全部卡片（改写后又与仓库版本分叉）。
// 用法：node skill/build-dist.mjs [--out <目录>]
// 退出码：0 打包完成；1 缺文件/自检不过；3 读不出
import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, rmSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { walkByExt } from './fs-walk.mjs';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = (() => {
  const p = join(ROOT, 'VERSION');
  return existsSync(p) ? readFileSync(p, 'utf8').trim() : null;
})();
if (!VERSION) { console.error('缺 VERSION 文件（仓库根）：版本号是分发物的一部分，不许猜'); process.exit(3); }

const argv = process.argv.slice(2);
const outIdx = argv.indexOf('--out');
// 默认**打到仓库外面**：dist 留在仓库里会被 tools/check-rot.mjs 当成正文扫一遍，
// 立刻多出 23 处「文档腐化」（实测）——那份检查扫的是仓库里的文档，不该扫构建产物。
const OUT = resolve(outIdx >= 0
  ? argv[outIdx + 1]
  : join(ROOT, '..', '_dist', 'zegel-donegate-' + VERSION));
if (OUT.startsWith(ROOT + require_sep())) {
  console.log('注意：--out 指在仓库内。tools/check-rot.mjs 会把构建产物里的文档也扫一遍，十二条会红。');
}
function require_sep() { return process.platform === 'win32' ? '\\' : '/'; }

// 发什么：原样搬，保持相对位置
const PAYLOAD = [
  'donegate',            // 写方 skill（SKILL.md + 15 张卡）
  'donegate-judge',      // 判方 skill
  'donegate-forge',      // 搭积木工坊 skill（造适配器 / 接入并淘汰新砖头）
  '设计',                      // 规则原文：卡片里 93 处 `../设计/` `../../设计/` 的目标
  'tools',                    // 自检脚本（check-package / verify-spec / check-rot）
  '参考',                      // 设计包引用它的 4 处（67 条矩阵 / 工具审计 / 失效链 / 解法册）
  '归档',                      // 设计包引用它的 2 处（五轮评审、自查对照）
  'README.md',                // 设计/*.md 里 3 处 `../README.md`
  'LICENSE',                  // MIT（业主 2026-11-19 定）
  'CHANGELOG.md',             // 版本语义
  'skill/10-规格缺口定论（技能版）.md', // 门0 卡唯一点名引用的管理文档
  'skill/17-砂浆适配器协议.md',        // 工坊技能的规则本体（forge 卡直接引用它）
  'skill/06-机械化需求清单.md'         // skill/10 引用它（M-18 / M-21 的原话）
  , 'skill/check-skills.mjs'            // 第 4 条自检：技能到底能不能被加载（0.1.1 加，冷启动实测缺它）
];

// 打包前先核 README 里那 8 个可重算的数字（2026-11-20 加：check-rot 不认这些数字，
// 当时 README 有 4 个数字是错的而 check-rot 全绿）。不通过就不许出包——出包是给人看的，错数字比错代码更难发现。
{
  const r = spawnSync(process.execPath, [join(ROOT, 'skill', 'check-dist-doc.mjs')], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error('打包中止：docs/dist-README.md 里的数字与仓库实际值对不上\n' + (r.stdout || '') + (r.stderr || ''));
    process.exit(1);
  }
}

if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const copied = [];
for (const rel of PAYLOAD) {
  const src = join(ROOT, rel);
  if (!existsSync(src)) { console.error('缺分发物：' + rel); process.exit(1); }
  const dst = join(OUT, rel);
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst, { recursive: true });
  const stat = statSync(dst);
  copied.push([rel, stat.isDirectory() ? readdirSync(dst, { recursive: true }).filter((x) => statSync(join(dst, x)).isFile()).length : 1]);
}

// 管理文档降级：分发包只带「读它就是理解规则」的文档，不带试点管理目录（handoff / 读数 / 评分器 / 交接）。
// 这三份文档里指向管理目录的链接，在**包里**降成纯文本并注明——这样「包内 0 死链」这条门禁仍然是真门禁，
// 而不是靠豁免名单糊过去。仓库源文件一个字符都不改；降级清单就是下面的三条。
const 管理链接降级 = [
  ['skill/06-机械化需求清单.md', /\[([^\]]+)\]\(\.\.\/runner\/README\.md\)/g],
  ['skill/10-规格缺口定论（技能版）.md', /\[([^\]]+)\]\((04-复查发现|00-准备清单)\.md\)/g]
];
const 已降级 = [];
for (const [rel, re] of 管理链接降级) {
  const f = join(OUT, rel);
  if (!existsSync(f)) continue;
  const before = readFileSync(f, 'utf8');
  const after = before.replace(re, (m, text) => { 已降级.push(rel + ' → ' + m); return text + '（管理文档，不在分发包内）'; });
  if (after !== before) writeFileSync(f, after, 'utf8');
}
writeFileSync(join(OUT, 'VERSION'), VERSION + '\n', 'utf8');
// README 必须在审计**之前**落盘：早先它在审计之后写，于是审计查的是从仓库直接复制过来的
// 那份 README（里面 `docs/命名与定位.md` 不在包里），而真正发出去的是 dist README——
// 查的和发的是两个文件，这条门禁等于没查。
writeFileSync(join(OUT, 'README.md'), readFileSync(join(ROOT, 'docs', 'dist-README.md'), 'utf8').replaceAll('{{VERSION}}', VERSION), 'utf8');

// 链接审计：在**打包后的布局**里逐条解析相对链接，死的直接判失败（这是「能红」的那一条）
// 反引号里的 `[标签](地址)` 是在讲链接怎么写，不是链接本身，跳过代码段。
const dead = [];
const walkMd = (d) => walkByExt(d, ['.md']); // 遍历逻辑在 skill/fs-walk.mjs
let links = 0;
for (const f of walkMd(OUT)) {
  const t = readFileSync(f, 'utf8');
  for (const m of t.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    // `[标签](<带空格的地址>)` 是 markdown 里给地址加尖括号的写法，解析前要脱掉尖括号
    const u = m[1].replace(/^<(.*)>$/, '$1');
    const ls = t.lastIndexOf('\n', m.index) + 1;
    if ((t.slice(ls, m.index).match(/`/g) || []).length % 2 === 1) continue;
    if (/^(https?:|#|mailto:)/.test(u)) continue;
    links++;
    const target = resolve(dirname(f), u.replace(/#.*$/, ''));
    if (!existsSync(target)) dead.push(relative(OUT, f) + ' → ' + u);
  }
}

console.log('打包完成：' + relative(ROOT, OUT));
for (const [rel, n] of copied) console.log('  ' + rel.padEnd(34) + n + ' 个文件');
console.log('管理文档链接降级：' + 已降级.length + ' 处（清单见 build-dist.mjs 的 管理链接降级）');
console.log('链接审计：' + links + ' 条相对链接，死链 ' + dead.length + ' 条');
for (const d of dead.slice(0, 20)) console.log('  ✗ ' + d);
if (dead.length > 0) { console.error('RESULT: 分发包里有死链——不许发'); process.exit(1); }
console.log('RESULT: 打包完成且包内相对链接全部可达');
process.exit(0);
