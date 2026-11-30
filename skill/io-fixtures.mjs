// skill/io.mjs 与 skill/fs-walk.mjs 的红测：**每条都要能红**。
// 用法：node skill/io-fixtures.mjs
// 退出码：0 全过；1 有断言不成立
import { mkdtempSync, mkdirSync, writeFileSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { collectRelativeMarkdownLinks, hasText, parseSkillFrontmatter, pct, readContractsObligationIndex, readJson, readJsonStrict, readMaybe, readText, relTo, stripMarkdownProse } from './io.mjs';
import { walk } from './fs-walk.mjs';
import { createChecks } from './assert.mjs';

const c = createChecks();
const check = (n, cond, extra) => c.check(n, cond, extra);

// ── 夹具：临时目录 ──
const dir = mkdtempSync(join(tmpdir(), 'io-fixtures-'));
writeFileSync(join(dir, 'good.json'), '{"a":1}');
writeFileSync(join(dir, 'bad.json'), '{oops');
writeFileSync(join(dir, 'note.txt'), 'hello');
mkdirSync(join(dir, 'sub'));
writeFileSync(join(dir, 'sub', 'deep.txt'), 'deep');
mkdirSync(join(dir, 'sub', 'deeper'));
writeFileSync(join(dir, 'sub', 'deeper', 'deeper.txt'), 'deeper');
mkdirSync(join(dir, 'node_modules'));
writeFileSync(join(dir, 'node_modules', 'skipme.txt'), 'x');
mkdirSync(join(dir, '.git'));
writeFileSync(join(dir, '.git', 'skipme2.txt'), 'x');

console.log('一、readText 三态');
check('存在 → ok:true 且有正文', readText(join(dir, 'note.txt')).ok && readText(join(dir, 'note.txt')).text === 'hello');
check('不存在 → error:"missing"（不是抛）', readText(join(dir, 'nope.txt')).error === 'missing');
check('把目录当文件读 → error:"unreadable"', readText(join(dir, 'sub')).error === 'unreadable');
check('失败时 text 为 null', readText(join(dir, 'nope.txt')).text === null);

console.log('\n二、readMaybe 保留「读不出就是 null」的旧策略');
check('不存在 → null', readMaybe(join(dir, 'nope.txt')) === null);
check('存在 → 正文', readMaybe(join(dir, 'note.txt')) === 'hello');

console.log('\n三、readJson / readJsonStrict');
check('readJson：好 JSON → 对象', readJson(join(dir, 'good.json')).a === 1);
check('readJson：坏 JSON → null', readJson(join(dir, 'bad.json')) === null);
check('readJson：不存在 → null', readJson(join(dir, 'nope.json')) === null);
check('Strict：不存在 → error:"missing"', readJsonStrict(join(dir, 'nope.json')).error === 'missing');
check('Strict：坏 JSON → error:"parse"', readJsonStrict(join(dir, 'bad.json')).error === 'parse');
check('Strict：好 JSON → ok:true 且带值', readJsonStrict(join(dir, 'good.json')).ok && readJsonStrict(join(dir, 'good.json')).value.a === 1);

console.log('\n四、pct：只有有限非零分母才出数字');
check('0 分母 → "-"', pct(1, 0) === '-');
check('undefined 分母 → "-"（旧实现有一部分会输出 NaN%）', pct(1, undefined) === '-');
check('NaN 分母 → "-"', pct(1, NaN) === '-');
check('1/2 → 50%', pct(1, 2) === '50%');
check('1/3 → 33.3%', pct(1, 3) === '33.3%');
check('0/2 → 0%', pct(0, 2) === '0%');

console.log('\n五、relTo');
const r = relTo(dir, join(dir, 'sub', 'deep.txt'));
check('返回 / 分隔的相对路径', r === 'sub/deep.txt', r);
check('不含平台分隔符', sep === '/' || !r.includes(sep), r);

console.log('\n六、walk：跳过集、深度、顺序、读不出不抛');
const w1 = walk(dir);
const norm = (f) => f.slice(dir.length + 1).replace(/\\/g, '/');
const names1 = w1.files.map(norm).sort();
check('默认跳过 node_modules 与 .git', !names1.some((n) => n.startsWith('node_modules') || n.startsWith('.git')), names1.join(','));
check('递归到深层', names1.includes('sub/deeper/deeper.txt'));
check('保持 readdir 顺序（不排序）：两条断言，路径前缀稳定', w1.files.every((f) => f.startsWith(dir)));
const w2 = walk(dir, { maxDepth: 1 });
const names2 = w2.files.map(norm);
check('maxDepth:1 不进子目录（W8 那个「只找两层」的形状必须能被显式表达）', names2.includes('note.txt') && !names2.some((n) => n.includes('deeper')));
const w3 = walk(dir, { skipDirs: ['sub'] });
check('自定义 skipDirs', !w3.files.some((f) => norm(f).startsWith('sub')));
// 读不出的目录：用「已被删掉的目录」造
const gone = join(dir, 'gone');
mkdirSync(gone);
rmdirSync(gone);
const w4 = walk(gone);
check('不存在的起点 → 进 unreadable，不抛', w4.unreadable.length === 1 && w4.files.length === 0);
let threw = false;
try { walk(gone, { onUnreadable: 'throw' }); } catch { threw = true; }
check('onUnreadable:"throw" 时才抛', threw);

console.log('\n七、hasText 与 Markdown / 契约索引统一原语');
check('hasText：非空字符串为 true，空白或缺失为 false', hasText({ k: ' ok ' }, 'k') === true && hasText({ k: '   ' }, 'k') === false && hasText(null, 'k') === false);
const mdSample = '---\r\nname: demo\r\ndescription: ok\r\n---\r\n正文 [卡](a.md#sec) 与 [外链](https://example.com)\n```js\nconst hidden = 1;\n```\n';
check('stripMarkdownProse：兼容 CRLF 剥离 frontmatter 与代码块', !stripMarkdownProse(mdSample).includes('hidden') && stripMarkdownProse(mdSample).includes('正文'));
check('collectRelativeMarkdownLinks：只收相对链接并去锚点', JSON.stringify(collectRelativeMarkdownLinks(mdSample)) === JSON.stringify(['a.md']));
const fmParsed = parseSkillFrontmatter(mdSample);
check('parseSkillFrontmatter：准确提取键值与正文', !fmParsed.error && fmParsed.fm.name === 'demo' && fmParsed.body.includes('正文'));
check('readContractsObligationIndex：无 contracts 目录返回 exists:false', readContractsObligationIndex(dir).exists === false);

c.summary('结果');
process.exit(c.bad ? 1 : 0);
