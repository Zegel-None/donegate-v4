// skill/schema-lite.mjs 的红测夹具：覆盖合法完整契约、缺必填、坏类型、G-06 互斥、CLI 退出码（0/2/3）与可读行数预算检查。
// 用法：node skill/schema-lite-fixtures.mjs
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from './assert.mjs';
import { validateContractSchema } from './schema-lite.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'schema-lite.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'schema-fix-'));

const validFull = {
  id: 'c01',
  title: '示例契约',
  why: '验证 schema-lite。',
  scope: ['src/c01/'],
  owner: '业主',
  provisional: true,
  obligations: [{
    id: 'o1',
    kind: 'command',
    command: 'node -e "process.exit(0)"',
    expect: { exitCode: 0 },
    frozenHash: 'a'.repeat(64),
    signedBy: '业主',
    required: true,
    claim: '返回 0',
    observable: 'exitCode === 0',
    scope: '不覆盖其他模块',
    inputClasses: ['正常'],
    servesSuccessCriterion: '能跑通'
  }]
};

function runSchemaCli(filePath, extra = []) {
  return spawnSync(process.execPath, [SCRIPT, filePath, ...extra], { encoding: 'utf8' });
}

try {
  const lineCount = readFileSync(SCRIPT, 'utf8').trimEnd().split(/\r?\n/).length;
  c.check(`schema-lite.mjs 行数 ≤160（非压行清晰拆分，实测 ${lineCount} 行）`, lineCount <= 160, `lines=${lineCount}`);

  const pGood = join(tmp, 'good.json');
  writeFileSync(pGood, JSON.stringify(validFull, null, 2));
  const rGood = runSchemaCli(pGood);
  c.check('完整合法契约 → 退 0', rGood.status === 0, `exit=${rGood.status} err=${rGood.stderr}`);

  const pMissing = join(tmp, 'missing.json');
  const { title: _title, scope: _scope, ...missingTop } = validFull;
  writeFileSync(pMissing, JSON.stringify(missingTop, null, 2));
  const rMissing = runSchemaCli(pMissing);
  c.check('缺必填字段 (title/scope) → 退 2', rMissing.status === 2 && rMissing.stderr.includes('/title'), `exit=${rMissing.status} err=${rMissing.stderr}`);

  const pBadType = join(tmp, 'bad-type.json');
  const badType = structuredClone(validFull);
  badType.obligations[0].expect.exitCode = '0';
  writeFileSync(pBadType, JSON.stringify(badType, null, 2));
  const rBadType = runSchemaCli(pBadType);
  c.check('坏类型 expect.exitCode:"0" → 退 2 且点名指针', rBadType.status === 2 && rBadType.stderr.includes('/obligations/0/expect/exitCode'), `exit=${rBadType.status}`);

  const badG06 = structuredClone(validFull);
  badG06.obligations[0].expect.standard = '互斥字段';
  const eG06 = validateContractSchema(badG06);
  c.check('G-06 互斥：command 含 expect.standard 必报错', eG06.some((x) => x.includes('/obligations/0/expect/standard')), eG06.join('; '));

  const badJson = join(tmp, 'corrupt.json');
  writeFileSync(badJson, '{bad json');
  const rBadJson = runSchemaCli(badJson);
  c.check('损坏 JSON → 退 2', rBadJson.status === 2, `exit=${rBadJson.status}`);

  const rMissingFile = runSchemaCli(join(tmp, 'nope.json'));
  c.check('不存在的文件 → 退 3', rMissingFile.status === 3, `exit=${rMissingFile.status}`);

  const infraOk = { ...validFull, role: 'infra' };
  const infraBad = { ...validFull, role: 'helper-unknown' };
  c.check('合法 role="infra" 底座契约 → 放行，非法 role → 拦截', validateContractSchema(infraOk).length === 0 && validateContractSchema(infraBad).some((x) => x.includes('/role')));

  const minimalRunner = { id: 'c-min', obligations: [{ id: 'o1', kind: 'command', command: 'node -e ""', expect: { exitCode: 0 } }] };
  c.check('runner 模式放行最小合法契约', validateContractSchema(minimalRunner, { full: false }).length === 0);
  c.check('runner 模式拦截缺 id 契约', validateContractSchema({ obligations: minimalRunner.obligations }, { full: false }).length > 0);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

c.summary('结果');
process.exit(c.bad ? 1 : 0);
