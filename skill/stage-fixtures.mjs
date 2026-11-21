// skill/check-stage.mjs 的红测夹具：覆盖退 3（无 decisions/空/坏日期）、退 1（超期）、退 0（四段 T1a/T1b/T1c/T1完整 + 边界未超期）。
// 用法：node skill/stage-fixtures.mjs
// 退出码：0 全部符合预期；1 有断言不成立
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from './assert.mjs';
import { evalStageGate } from './check-stage.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'check-stage.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'stage-fix-'));

function runStageCli(dir, extra = []) {
  return spawnSync(process.execPath, [SCRIPT, '--root', dir, ...extra], { encoding: 'utf8' });
}

function writeContract(dir, id, cleared) {
  const cDir = join(dir, 'contracts', id);
  mkdirSync(cDir, { recursive: true });
  writeFileSync(join(cDir, 'contract.json'), JSON.stringify({
    id,
    obligations: [{
      id: id + '-o1',
      kind: 'command',
      command: 'node -e "process.exit(0)"',
      expect: { exitCode: 0 },
      required: true,
      signedBy: cleared ? '业主' : '',
      ...(cleared ? { teeth: { at: '2026-11-20', tier: 'A', result: 'killed' } } : {})
    }]
  }, null, 2));
}

try {
  // 1. 无 decisions/ → 退 3（不许当成未到期）
  const dNoDec = join(tmp, 'no-dec');
  mkdirSync(dNoDec, { recursive: true });
  const rNoDec = runStageCli(dNoDec);
  c.check('无 decisions/ 退 3（无法判断）', rNoDec.status === 3 && rNoDec.stdout.includes('RESULT: 无法判断'), `exit=${rNoDec.status} out=${rNoDec.stdout.trim()}`);

  // 2. decisions/ 目录空 → 退 3
  const dEmptyDec = join(tmp, 'empty-dec');
  mkdirSync(join(dEmptyDec, 'decisions'), { recursive: true });
  const rEmptyDec = runStageCli(dEmptyDec);
  c.check('decisions/ 为空退 3', rEmptyDec.status === 3, `exit=${rEmptyDec.status}`);

  // 3. decisions/ 文件名解析不出日期 → 退 3
  const dBadName = join(tmp, 'bad-name');
  mkdirSync(join(dBadName, 'decisions'), { recursive: true });
  writeFileSync(join(dBadName, 'decisions', 'readme.md'), '# note\n');
  const rBadName = runStageCli(dBadName);
  c.check('decisions/ 无合法日期前缀退 3', rBadName.status === 3, `exit=${rBadName.status}`);

  // 4. 超期必退 1（T1a：首轮 2026-01-01，真实今天 > 2026-02-01，不传 --today 也必退 1）
  const dOverdue = join(tmp, 'overdue-real');
  mkdirSync(join(dOverdue, 'decisions'), { recursive: true });
  writeFileSync(join(dOverdue, 'decisions', '2026-01-01-init.md'), '# init\n');
  const rOverdue = runStageCli(dOverdue);
  c.check('超期必退 1 且点名「已过 T1a 期限」', rOverdue.status === 1 && rOverdue.stdout.includes('已过 T1a 期限'), `exit=${rOverdue.status} out=${rOverdue.stdout.trim()}`);

  // 5. 四段正常（未超期）→ 退 0 且段标/期限正确
  const dT1a = join(tmp, 't1a');
  mkdirSync(join(dT1a, 'decisions'), { recursive: true });
  writeFileSync(join(dT1a, 'decisions', '2026-11-20-init.md'), '# init\n');
  writeFileSync(join(dT1a, 'decisions', '2026-12-01-later.md'), '# later\n');
  const rT1a = runStageCli(dT1a, ['--today', '2026-11-20']);
  c.check('T1a 未超期退 0（生效 3/9，期限 2026-12-20）', rT1a.status === 0 && rT1a.stdout.includes('stage=T1a 生效 3/9 期限 2026-12-20'), `exit=${rT1a.status} out=${rT1a.stdout.trim()}`);

  // 6. T1b（1 个通关契约 → 2 个月末 5/9）
  const dT1b = join(tmp, 't1b');
  mkdirSync(join(dT1b, 'decisions'), { recursive: true });
  writeFileSync(join(dT1b, 'decisions', '2026-11-20-init.md'), '# init\n');
  writeContract(dT1b, 'c01', true);
  const rT1b = runStageCli(dT1b, ['--today', '2027-01-20']);
  c.check('T1b（边界当日未超期）退 0（生效 5/9，期限 2027-01-20）', rT1b.status === 0 && rT1b.stdout.includes('stage=T1b 生效 5/9 期限 2027-01-20（剩余 0 天）'), `exit=${rT1b.status} out=${rT1b.stdout.trim()}`);
  const rT1bOver = runStageCli(dT1b, ['--today', '2027-01-21']);
  c.check('T1b 过一天（2027-01-21）即退 1', rT1bOver.status === 1 && rT1bOver.stdout.includes('已过 T1b 期限'), `exit=${rT1bOver.status}`);

  // 7. T1c（4 个契约 → 3 个月末 8/9）
  const dT1c = join(tmp, 't1c');
  mkdirSync(join(dT1c, 'decisions'), { recursive: true });
  writeFileSync(join(dT1c, 'decisions', '2026-11-20-init.md'), '# init\n');
  for (let i = 1; i <= 4; i++) writeContract(dT1c, 'c0' + i, false);
  const rT1c = evalStageGate(dT1c, '2026-12-01');
  c.check('T1c（4 契约）退 0（生效 8/9，期限 2027-02-20）', rT1c.exitCode === 0 && rT1c.stage === 'T1c' && rT1c.deadline === '2027-02-20', rT1c.line);

  // 8. T1完整（8 个契约 → 4 个月末 9/9）
  const dT1full = join(tmp, 't1full');
  mkdirSync(join(dT1full, 'decisions'), { recursive: true });
  writeFileSync(join(dT1full, 'decisions', '2026-11-20-init.md'), '# init\n');
  for (let i = 1; i <= 8; i++) writeContract(dT1full, 'c0' + i, false);
  const rT1full = evalStageGate(dT1full, '2027-03-20');
  c.check('T1完整（8 契约）退 0（生效 9/9，期限 2027-03-20）', rT1full.exitCode === 0 && rT1full.stage === 'T1完整' && rT1full.deadline === '2027-03-20', rT1full.line);

  // 9. 反例：有 signedBy 但 teeth=survived 不得升 T1b
  const dToothless = join(tmp, 'toothless');
  mkdirSync(join(dToothless, 'decisions'), { recursive: true });
  writeFileSync(join(dToothless, 'decisions', '2026-11-20-init.md'), '# init\n');
  mkdirSync(join(dToothless, 'contracts', 'c01'), { recursive: true });
  writeFileSync(join(dToothless, 'contracts', 'c01', 'contract.json'), JSON.stringify({
    id: 'c01',
    obligations: [{ id: 'o1', kind: 'command', command: 'node -e ""', expect: { exitCode: 0 }, required: true, signedBy: '业主', teeth: { at: '2026-11-20', tier: 'A', result: 'survived' } }]
  }));
  const rToothless = evalStageGate(dToothless, '2026-11-20');
  c.check('反例：无牙契约不升 T1b，仍为 T1a', rToothless.stage === 'T1a', rToothless.line);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

c.summary('结果');
process.exit(c.bad ? 1 : 0);
