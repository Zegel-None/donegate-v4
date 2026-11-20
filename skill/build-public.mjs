// 公开分发包构建：只装「读规则 + 跑自检」必需的东西；调研、评审过程与试点管理材料留在私有仓。
// 与 build-dist.mjs 的区别：build-dist 出的是「技能包 zip」（含调研出处以便逐条核证据），
// 本脚本出的是 **公开 GitHub 仓**（给陌生人装来用，因此不带 67 条分册、225 条解法册、横评、评审记录）。
// 为什么要单独一份脚本：两种受众的需求相反——zip 包要能追溯证据，公开仓要不啰嗦。
//   用同一份清单会二选一地得罪一边：要么公开仓塞 1.1 MB 调研，要么 zip 包里的出处链接变成死链。
// 用法：node skill/build-public.mjs [--out <目录>]     （默认打到仓库外 ../_public/DoneGate）
// 退出码：0 打包完成且链接全可达；1 缺文件或包内有死链；3 读不出 VERSION
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, cpSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkByExt } from './fs-walk.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PKG_VERSION = (() => {
  const p = join(ROOT, 'VERSION');
  if (!existsSync(p)) { console.error('缺 VERSION 文件（仓库根）'); process.exit(3); }
  return readFileSync(p, 'utf8').trim();
})();

const argv = process.argv.slice(2);
const outIdx = argv.indexOf('--out');
const OUT = resolve(outIdx >= 0 && argv[outIdx + 1]
  ? argv[outIdx + 1]
  : join(ROOT, '..', '_public', 'DoneGate'));

// 公开仓装什么：每一条都必须回答「陌生人装来用，缺了它就读不懂规则或跑不了自检吗」
const PAYLOAD = [
  ['donegate', '写方技能：路由器 + 15 张操作卡'],
  ['donegate-judge', '判方技能：只能 /donegate-judge 调起，只答 pass/fail/unknown'],
  ['设计', '规则原文（02-规格 / 07-结论 / adr）；卡片里 82 处链接落到这里'],
  ['tools', '三条结构自检：结构、规则、文档腐化'],
  ['skill/10-规格缺口定论（技能版）.md', '规格里 11 处没写死的地方照设计该怎么读（G-01~G-11）'],
  ['skill/06-机械化需求清单.md', '技能版治不了、留给插件版的缺口（M-01~M-21）'],
  ['skill/check-skills.mjs', '第 4 条自检：技能到底能不能被加载'],
  // 只留「设计文档直接引用、且本身就是证据」的四份；67 条分册与 225 条解法册是调研过程，留私有仓
  ['参考/22-67问题防御矩阵.md', '67 条问题的逐条处置（07-结论 与 设计/README 引它作证据）'],
  ['参考/22-67问题防御矩阵.jsonl', '同上，机器可读版（06-验证方案 引它）'],
  ['参考/23-工具覆盖审计与补选.md', '工具选型与覆盖审计（设计/04-RFC 引它；check-package 也点名要求它在）'],
  ['参考/24-串联失效链.jsonl', '七条串联失效链台账（08-失效链 引它）']
];

for (const rel of ['CHANGELOG.md', 'LICENSE', 'docs/public-README.md']) {
  if (!existsSync(join(ROOT, rel))) { console.error('缺必需文件：' + rel); process.exit(1); }
}

if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const copied = [];
for (const [rel, why] of PAYLOAD) {
  const src = join(ROOT, rel);
  if (!existsSync(src)) { console.error('缺分发物：' + rel); process.exit(1); }
  const dst = join(OUT, rel);
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst, { recursive: true });
  const n = statSync(dst).isDirectory()
    ? readdirSync(dst, { recursive: true }).filter((x) => statSync(join(dst, x)).isFile()).length
    : 1;
  copied.push([rel, n, why]);
}

writeFileSync(join(OUT, 'VERSION'), PKG_VERSION + '\n', 'utf8');
writeFileSync(join(OUT, 'LICENSE'), readFileSync(join(ROOT, 'LICENSE')));
writeFileSync(join(OUT, 'CHANGELOG.md'), readFileSync(join(ROOT, 'CHANGELOG.md')));
writeFileSync(join(OUT, 'README.md'), readFileSync(join(ROOT, 'docs', 'public-README.md'), 'utf8').replaceAll('{{VERSION}}', PKG_VERSION), 'utf8');

// 降级：包里指向「已在私有仓、公开仓不带」的链接，改成纯文本并注明。
// 为什么必须降级而不是留着：公开仓的门禁要求包内 0 死链——留着就是 20 条死链，
// 而靠豁免名单糊过去等于把「0 死链」这条门禁变成假的。
// 注意：URL 里可能有空格（如 `20-一个人的长周期项目-vibe coding成功率横评与推荐做法.md`），
// 早先用 `[^)\s]+` 会漏掉这类链接，结果它们在包里一直是死链而没被降级（实测 1 条）。
const downgraded = [];
const linkRe = /\[([^\]]*)\]\(([^)]+)\)/g;
for (const f of walkByExt(OUT, ['.md'])) {
  const text = readFileSync(f, 'utf8');
  const next = text.replace(linkRe, (whole, label, url) => {
    if (/^(https?:|#|mailto:)/.test(url)) return whole;
    const target = resolve(dirname(f), url.replace(/#.*$/, ''));
    if (existsSync(target)) return whole;
    downgraded.push(relative(OUT, f).split(sep).join('/') + ' → ' + url);
    return (label.trim() || '相关材料') + '（调研/评审材料，不在公开分发包内）';
  });
  if (next !== text) writeFileSync(f, next, 'utf8');
}

// 审计：降级之后必须 0 死链，否则说明还有没降到的
const dead = [];
let links = 0;
for (const f of walkByExt(OUT, ['.md'])) {
  for (const m of readFileSync(f, 'utf8').matchAll(linkRe)) {
    const url = m[2];
    if (/^(https?:|#|mailto:)/.test(url)) continue;
    links++;
    if (!existsSync(resolve(dirname(f), url.replace(/#.*$/, '')))) {
      dead.push(relative(OUT, f).split(sep).join('/') + ' → ' + url);
    }
  }
}

const allFiles = readdirSync(OUT, { recursive: true })
  .filter((x) => { try { return statSync(join(OUT, x)).isFile(); } catch { return false; } });
const totalKB = Math.round(allFiles.reduce((s, x) => s + statSync(join(OUT, x)).size, 0) / 1024);

console.log(`公开分发包：${relative(ROOT, OUT) || OUT}  （版本 ${PKG_VERSION}）`);
for (const [rel, n, why] of copied) console.log('  ' + rel.padEnd(34) + String(n).padStart(3) + ' 个文件   ' + why);
console.log(`  合计 ${allFiles.length} 个文件 / ${totalKB} KB`);
console.log(`降级链接 ${downgraded.length} 处（目标留在私有仓）：`);
for (const d of downgraded) console.log('  · ' + d);
console.log(`链接审计：${links} 条相对链接，死链 ${dead.length} 条`);
for (const d of dead.slice(0, 20)) console.log('  ✗ ' + d);
if (dead.length > 0) { console.error('RESULT: 公开包里还有死链——不许发'); process.exit(1); }
console.log('RESULT: 公开包构建完成且包内相对链接全部可达');
process.exit(0);
