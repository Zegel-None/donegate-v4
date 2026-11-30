// skill/hash.mjs 的红测：**每条都要能红**。改了归一化或漏了某条规则，这里必须失败。
// 用法：node skill/hash-fixtures.mjs
// 退出码：0 全过；1 有断言不成立（并打印哪一条）
import { sha256, sha256Short, sortKeysDeep, frozenHashOf, materialFingerprintOf } from './hash.mjs';
import { createChecks } from './assert.mjs';


const c = createChecks();
const check = (n, cond, extra) => c.check(n, cond, extra);

const eq = (name, got, want) => check(name + '（' + String(got).slice(0, 20) + '）', got === want, 'want ' + String(want).slice(0, 20));

console.log('一、原始哈希');
eq('string 与同内容 Buffer 同值', sha256('abc'), sha256(Buffer.from('abc', 'utf8')));
eq('undefined 当空串（不再抛）', sha256(undefined), sha256(''));
eq('空串与 undefined 同值', sha256(''), sha256(undefined));
eq('sha256("abc") 的已知值', sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

console.log('\n二、截断口径');
eq('sha256Short 默认 12 位', sha256Short('abc').length, 12);
eq('sha256Short 16 位', sha256Short('abc', 16).length, 16);
check('截断值是全长前缀', sha256('abc').startsWith(sha256Short('abc', 16)));

console.log('\n三、递归键排序（嵌套对象也要排）');
eq('排序后序列化稳定', JSON.stringify(sortKeysDeep({ b: 1, a: { d: 2, c: 3 } })), '{"a":{"c":3,"d":2},"b":1}');
check('数组保序（不排序）', JSON.stringify(sortKeysDeep([3, 1, 2])) === '[3,1,2]');
eq('键序不同 → 哈希相同', sha256(JSON.stringify(sortKeysDeep({ x: 1, y: 2 }))), sha256(JSON.stringify(sortKeysDeep({ y: 2, x: 1 }))));

console.log('\n四、frozenHash 归一化（G-09 精确化）');
const base = {
  id: 'c01', kind: 'command', command: 'node x.mjs', expect: { exitCode: 0 },
  claim: '同键保留首个', observable: 'stdout 命中', scope: '不覆盖空数组',
  frozenHash: '（自身，必须被排除）', teeth: { at: '2026-11-19', tier: 'A', result: 'killed' },
  signedBy: '业主'
};
const h1 = frozenHashOf(base);
check('排除 frozenHash 自身：改它不影响哈希', frozenHashOf({ ...base, frozenHash: 'another' }) === h1);
check('排除 teeth：改实验记录不影响哈希', frozenHashOf({ ...base, teeth: { at: '2026-01-01', tier: 'B', result: 'survived' } }) === h1);
check('排除 signedBy：换签字人不影响哈希（W24b 的分歧点）', frozenHashOf({ ...base, signedBy: '另一个签字人' }) === h1);
check('键序无关', frozenHashOf({ signedBy: base.signedBy, teeth: base.teeth, frozenHash: base.frozenHash, ...Object.fromEntries(Object.entries(base).filter(([k]) => !['signedBy', 'teeth', 'frozenHash'].includes(k)).reverse()) }) === h1);
check('**改判据内容必变**（claim）', frozenHashOf({ ...base, claim: '同键保留末个' }) !== h1);
check('**改 scopeAck 必变**（G-10 定它参与哈希）', frozenHashOf({ ...base, scopeAck: { by: '业主', at: '2026-11-19' } }) !== h1);
check('**改 scope 必变**（scope 是内容）', frozenHashOf({ ...base, scope: '不覆盖 NaN' }) !== h1);

console.log('\n五、反例：如果按旧读法（不排除 signedBy）算，结果必须不同');
const oldRule = (o) => {
  const { frozenHash: _frozenHash, teeth: _teeth, ...rest } = o;
  return sha256(JSON.stringify(sortKeysDeep(rest)));
};
check('旧读法与现读法在 signedBy 变化时**分叉**（这就是本轮修掉的那个欠定）',
  oldRule({ ...base, signedBy: 'A' }) !== oldRule({ ...base, signedBy: 'B' }) && frozenHashOf({ ...base, signedBy: 'A' }) === frozenHashOf({ ...base, signedBy: 'B' }));

console.log('\n六、materialFingerprint 归一化（D01 统一口径）');
const fpA = materialFingerprintOf([{ path: 'b\\x.mjs', sha256: 'SHA256:' + 'AA'.repeat(32) }, { path: 'a/y.mjs', sha256: 'bb'.repeat(32) }]);
const fpB = materialFingerprintOf({ 'a/y.mjs': 'BB'.repeat(32), 'b/x.mjs': 'aa'.repeat(32) });
check('数组与映射表、斜杠方向、sha256: 前缀、大小写、顺序无关 → 同值 64 位裸 hex', fpA === fpB && /^[0-9a-f]{64}$/.test(fpA));
check('材料哈希改一个字节 → 指纹必变', fpA !== materialFingerprintOf({ 'a/y.mjs': 'bc' + 'bb'.repeat(31), 'b/x.mjs': 'aa'.repeat(32) }));

c.summary('结果');
process.exit(c.bad ? 1 : 0);
