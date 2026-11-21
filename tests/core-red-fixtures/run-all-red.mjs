// V4 L0 判定核 11 项缺陷「先红后绿」零依赖复现夹具套件
// 用法：node tests/core-red-fixtures/run-all-red.mjs [--json]
// 说明：本套件仅使用 Node 原生模块，不修改任何生产代码；在当前 V4 基线上逐项复现已知缺陷并输出实测退出码。
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const JSON_MODE = process.argv.includes('--json');

function mkTmp(prefix) {
  return mkdtempSync(join(tmpdir(), 'zegel-red-' + prefix + '-'));
}

function runNode(args, cwd = ROOT) {
  return spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
}

function runGit(dir, args) {
  return spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
}

const results = [];
function record(id, title, kind, beforeActual, afterExpected, reproduced, note) {
  results.push({ id, title, kind, beforeActual, afterExpected, reproduced, note });
}

// D01: pendingRecheck 传播引擎缺失
{
  const hasEngine = existsSync(join(ROOT, 'runner/engine.mjs'));
  record('D01', 'pendingRecheck 传播引擎缺失', 'code-missing', hasEngine ? 'exists' : 'missing', 'runner/engine.mjs exists & marks pendingRecheck', !hasEngine, '全仓尚无 runner/engine.mjs 依赖传播引擎');
}

// D02: check-reviewpack.mjs:268 不可读文件误退 1（规范应退 3）
{
  const dir = mkTmp('d02');
  try {
    const packDir = join(dir, 'c01');
    mkdirSync(packDir, { recursive: true });
    // 故意将期望的判据文件建成目录，使 readFileSync 抛错（读不出）
    mkdirSync(join(packDir, 'contract.json'), { recursive: true });
    writeFileSync(join(packDir, 'diff.patch'), 'diff --git a/a b/a\n');
    writeFileSync(join(packDir, 'run.log'), 'exit=0\n');
    writeFileSync(join(packDir, 'claim.md'), 'done\n');
    const r = runNode(['skill/check-reviewpack.mjs', '--pack', packDir]);
    record('D02', 'check-reviewpack 不可读文件误退 1', 'exit-mismatch', `exit=${r.status}`, 'exit=3', r.status === 1, '注释要求退 3，实测因文件不可读退 1');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// D03: check-orphans.mjs:105 写死「孤儿 0/0」装饰性文案
{
  const src = readFileSync(join(ROOT, 'skill/check-orphans.mjs'), 'utf8');
  const hasHardcoded = src.includes('孤儿 0/0');
  record('D03', 'check-orphans:105 写死「孤儿 0/0」文案', 'cosmetic', hasHardcoded ? 'hardcoded 0/0' : 'dynamic', 'dynamic count (keep :50/:56 intact)', hasHardcoded, '仅装饰性文案清理，严禁改动 :50/:56 判定逻辑');
}

// D04: B1 裁决确认（check-orphans.mjs 保持 some，不改代码）
{
  const src = readFileSync(join(ROOT, 'skill/check-orphans.mjs'), 'utf8');
  const usesSome = src.includes('.some(');
  record('D04', 'B1 裁决：check-orphans 保持 some（更严）', 'policy-lock', usesSome ? 'uses .some()' : 'not .some()', 'keep .some(), update spec errata only', usesSome, '已按 B1 裁决锁死代码口径，禁止改为 every');
}

// D05: 段位到期硬门 check-stage.mjs 缺失
{
  const hasStage = existsSync(join(ROOT, 'skill/check-stage.mjs'));
  record('D05', '段位到期硬门 skill/check-stage.mjs 缺失', 'code-missing', hasStage ? 'exists' : 'missing', 'overdue -> exit=1, no decisions/ -> exit=3', !hasStage, '按 B2 裁决应新建零依赖 skill/check-stage.mjs');
}

// D06: check-decisions.mjs 漏判已提交记录被删除（D）
{
  const dir = mkTmp('d06');
  try {
    runGit(dir, ['init']);
    runGit(dir, ['config', 'user.email', 'test@example.com']);
    runGit(dir, ['config', 'user.name', 'Test']);
    mkdirSync(join(dir, 'decisions'), { recursive: true });
    writeFileSync(join(dir, 'decisions/2026-11-20-init.md'), '# init\n');
    writeFileSync(join(dir, 'decisions/2026-11-20-keep.md'), '# keep\n');
    runGit(dir, ['add', '.']);
    runGit(dir, ['commit', '-m', 'init decisions']);
    // 删除已提交的决策记录（未提交删除 + 提交删除均可测，这里测未提交删除）
    rmSync(join(dir, 'decisions/2026-11-20-init.md'));
    const r = runNode(['skill/check-decisions.mjs', '--root', dir]);
    record('D06', 'check-decisions 漏判决策文件删除 (D)', 'false-green', `exit=${r.status}`, 'exit=1', r.status === 0, '删除已提交决策记录后当前实测仍 exit=0（漏拦）');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// D07: signedBy 纯字符串已正式登记为已知残余 RES-01
{
  const hasRes = existsSync(join(ROOT, 'docs/残余登记.md')) && readFileSync(join(ROOT, 'docs/残余登记.md'), 'utf8').includes('RES-01');
  record('D07', 'signedBy 冒名残余（已登记 RES-01）', 'known-residual', hasRes ? 'registered RES-01' : 'unregistered', 'tracked in docs/残余登记.md', hasRes, '已正式移出第一批并登记重开条件');
}

// D08: runner/run-criterion.mjs:71 坏类型 expect.exitCode:"0" 静默降为 null 退 3（应退 2）
{
  const dir = mkTmp('d08');
  try {
    const cPath = join(dir, 'bad-type-contract.json');
    writeFileSync(cPath, JSON.stringify({
      id: 'c-bad-type',
      obligations: [{ id: 'o1', kind: 'command', command: 'node -e "process.exit(0)"', expect: { exitCode: '0' } }]
    }, null, 2));
    const r = runNode(['runner/run-criterion.mjs', cPath]);
    record('D08', 'run-criterion 坏类型 expect.exitCode:"0" 误退 3', 'exit-mismatch', `exit=${r.status}`, 'exit=2', r.status === 3, '字符串 "0" 被静默降为 null 退 3，应作为坏类型事故退 2');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// D09: 循环依赖适配器与覆盖真空
{
  const hasAdapter = existsSync(join(ROOT, 'skill/adapters/codegraph-impact.mjs'));
  record('D09', '循环依赖零覆盖（codegraph-impact 缺失）', 'code-missing', hasAdapter ? 'exists' : 'missing', 'adapter detects cycle -> exit=1', !hasAdapter, '尚无 codegraph-impact 适配器接管 cycles 声明');
}

// D10: contract.json 缺少零依赖 schema-lite 校验
{
  const dir = mkTmp('d10');
  try {
    const hasSchema = existsSync(join(ROOT, 'skill/schema-lite.mjs'));
    const cPath = join(dir, 'missing-fields-contract.json');
    // 故意缺少 id / scope / why 等核心字段
    writeFileSync(cPath, JSON.stringify({
      obligations: [{ id: 'o1', kind: 'command', command: 'node -e "process.exit(0)"', expect: { exitCode: 0 } }]
    }, null, 2));
    const r = runNode(['runner/run-criterion.mjs', cPath]);
    record('D10', 'contract.json 缺少零依赖 schema-lite 校验', 'false-green', `schema-lite=${hasSchema ? 'yes' : 'no'}, exit=${r.status}`, 'schema-lite exists & malformed contract -> exit=2', !hasSchema && r.status === 0, '缺必填字段的畸形契约当前仍 exit=0 放过');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// D11: 脏工作区背书漏洞（runner 未采集 worktreeHash 与 isDirty）
{
  const dir = mkTmp('d11');
  try {
    runGit(dir, ['init']);
    runGit(dir, ['config', 'user.email', 'test@example.com']);
    runGit(dir, ['config', 'user.name', 'Test']);
    writeFileSync(join(dir, 'app.txt'), 'v1\n');
    runGit(dir, ['add', '.']);
    runGit(dir, ['commit', '-m', 'v1']);
    // 制造未提交脏改动
    writeFileSync(join(dir, 'app.txt'), 'v2-dirty\n');
    const cPath = join(dir, 'c.json');
    const repPath = join(dir, 'report.json');
    writeFileSync(cPath, JSON.stringify({
      id: 'c-dirty',
      obligations: [{ id: 'o1', kind: 'command', command: 'node -e "process.exit(0)"', expect: { exitCode: 0 } }]
    }, null, 2));
    const r = runNode([join(ROOT, 'runner/run-criterion.mjs'), cPath, '--report', repPath], dir);
    const rep = existsSync(repPath) ? JSON.parse(readFileSync(repPath, 'utf8')) : {};
    const missingAnchor = !('worktreeHash' in rep) && !('isDirty' in rep);
    record('D11', '脏工作区运行未采集 worktreeHash/isDirty', 'trust-gap', `exit=${r.status}, hasAnchor=${!missingAnchor}`, 'report records worktreeHash & isDirty=true', missingAnchor, '脏工作区跑出 exit=0 但报告未记录工作区树哈希与脏状态');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (JSON_MODE) {
  console.log(JSON.stringify(results, null, 2));
} else {
  for (const x of results) {
    console.log(`[${x.reproduced ? 'REPRODUCED' : 'UNEXPECTED'}] ${x.id} | ${x.title} | before=${x.beforeActual} -> after=${x.afterExpected}`);
  }
  const okCount = results.filter((x) => x.reproduced).length;
  console.log(`\nSUMMARY: ${okCount}/${results.length} baseline fixtures reproduced as expected.`);
}
process.exit(results.every((x) => x.reproduced) ? 0 : 1);
