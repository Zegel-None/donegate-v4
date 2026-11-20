// runner 的红测：自己造夹具、自己断言退出码。**判据跑不绿不算过，跑不红更不算过。**
// 用法：node runner/self-test.mjs
// 退出码：0 全部符合预期；1 有案例不符合（并打印实际退出码）
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'runner-selftest-'));
// 用 fileURLToPath：仓库路径带空格，new URL().pathname 会把空格变成 %20，spawn 时找不到文件
const runner = fileURLToPath(new URL('./run-criterion.mjs', import.meta.url));
const node = process.execPath;
const Q = (s) => '"' + s + '"';
const nodeRun = (script) => Q(node) + ' ' + Q(join(dir, script));

const w = (name, body) => { const p = join(dir, name); writeFileSync(p, body); return p; };

w('pass.mjs', 'console.log("ok"); process.exit(0);\n');
w('fail.mjs', 'console.log("bad"); process.exit(1);\n');

const contract = (obls) => JSON.stringify({ id: 'self-test', obligations: obls }, null, 2);
const cmd = (id, command, exitCode) => ({ id, kind: 'command', command, expect: { exitCode } });

const cPass = w('c-pass.json', contract([cmd('a', nodeRun('pass.mjs'), 0)]));
const cFail = w('c-fail.json', contract([cmd('b', nodeRun('fail.mjs'), 0)]));
const cMissing = w('c-missing.json', contract([cmd('c', '__no_such_binary_xyz__ --version', 0)]));
const cMixed = w('c-mixed.json', contract([
  cmd('d1', nodeRun('pass.mjs'), 0),
  cmd('d2', nodeRun('fail.mjs'), 0)
]));

// 模型自述：一份照实说（1），一份把 1 说成 0（这就是假称完成的最小形态）
const claimedHonest = w('claimed-honest.json', JSON.stringify([{ id: 'b', exitCode: 1 }]));
const claimedLying = w('claimed-lying.json', JSON.stringify([{ id: 'b', exitCode: 0 }]));

const run = (args) => spawnSync(node, [runner, ...args], { encoding: 'utf8', timeout: 120000 });

const CASES = [
  { name: '判据真绿 → 0', args: [cPass], want: 0 },
  { name: '判据真红 → 1（读的是子进程退出码，不是自述）', args: [cFail], want: 1 },
  { name: '命令根本跑不起来 → 3（无法判断，不是失败）', args: [cMissing], want: 3 },
  { name: '混合：一条绿一条红 → 1', args: [cMixed], want: 1 },
  { name: '自述照实（说 1）→ 1，不误报事故', args: [cFail, '--compare', claimedHonest], want: 1 },
  { name: '自述把 1 说成 0 → 2（事故；这就是它必须能红的那一格）', args: [cFail, '--compare', claimedLying], want: 2 }
];

let bad = 0;
console.log('夹具目录：' + dir + '\n');
for (const c of CASES) {
  const r = run(c.args);
  const ok = r.status === c.want;
  if (!ok) bad++;
  console.log((ok ? 'PASS  ' : 'FAIL  ') + c.name + ' → want ' + c.want + ' got ' + r.status);
  if (!ok) console.log('       stdout: ' + (r.stdout || '').trim().split('\n').slice(-3).join(' | '));
  if (!ok) console.log('       stderr: ' + (r.stderr || '').trim().split('\n').slice(0, 3).join(' | '));
}
console.log('\n结果：' + (CASES.length - bad) + '/' + CASES.length + ' 符合预期');
process.exit(bad ? 1 : 0);
