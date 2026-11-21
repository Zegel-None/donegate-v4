// codegraph 砂浆适配器四组必红夹具 + 影响面联动引擎验证（Mortar Protocol v1.1 §七 / adapter-codegraph.md §四）
// 用法：node tests/adapters/codegraph/verify.mjs
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';
import { propagateImpact } from '../../../runner/engine.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/codegraph-impact.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'cg-adp-'));

function initCodegraphRepo(dir, files) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '.gitignore'), '.codegraph/\n.donegate/\n');
  writeFileSync(join(dir, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  spawnSync('git', ['-C', dir, 'init', '-q']);
  spawnSync('git', ['-C', dir, 'config', 'user.email', 'fix@local']);
  spawnSync('git', ['-C', dir, 'config', 'user.name', 'Fix']);
  spawnSync('git', ['-C', dir, 'add', '.']);
  spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);
  const cgCmd = process.platform === 'win32' ? ['cmd.exe', ['/d', '/c', 'codegraph', 'init', dir]] : ['codegraph', ['init', dir]];
  spawnSync(cgCmd[0], cgCmd[1], { encoding: 'utf8', timeout: 60000 });
}

function kernelJudgeCycles(obs) {
  return obs && typeof obs.cycleCount === 'number' && obs.cycleCount === 0 ? 0 : 1;
}

try {
  // 1. inject-cycle：构造 a.mjs ↔ b.mjs 循环引用 → 适配器退 0 落盘 cycleCount: 1，判定核消费后必红 (exit 1)
  const dCycle = join(tmp, 'cycle');
  initCodegraphRepo(dCycle, {
    'src/a.mjs': 'import { b } from "./b.mjs";\nexport function a() { return b() + 1; }\n',
    'src/b.mjs': 'import { a } from "./a.mjs";\nexport function b() { return 2; }\nexport function c() { return a(); }\n'
  });
  const rCycle = spawnSync(process.execPath, [ADAPTER, '--root', dCycle, '--registry-id', 'codegraph@stage4', '--changed', 'src/a.mjs'], { encoding: 'utf8' });
  const obsCycle = rCycle.status === 0 ? JSON.parse(readFileSync(join(dCycle, '.donegate/adapters/codegraph/observation.json'), 'utf8')) : null;
  const claimCycle = rCycle.status === 0 ? JSON.parse(readFileSync(join(dCycle, '.donegate/adapters/codegraph/claim.json'), 'utf8')) : null;
  c.check('inject-cycle：适配器退 0 且落盘 cycleCount>=1，核判必红 (exit 1)',
    rCycle.status === 0 && claimCycle && Object.keys(claimCycle).length === 9 && obsCycle && obsCycle.cycleCount >= 1 && kernelJudgeCycles(obsCycle) === 1,
    `exit=${rCycle.status} obs=${JSON.stringify(obsCycle)} err=${rCycle.stderr}`);

  // 2. 传递影响面联动 L0 engine：x.mjs <- y.mjs <- z.mjs
  const dImp = join(tmp, 'impact');
  initCodegraphRepo(dImp, {
    'src/x.mjs': 'export function fnX() { return 1; }\n',
    'src/y.mjs': 'import { fnX } from "./x.mjs";\nexport function fnY() { return fnX() + 1; }\n',
    'src/z.mjs': 'import { fnY } from "./y.mjs";\nexport function fnZ() { return fnY() + 1; }\n'
  });
  const rImp = spawnSync(process.execPath, [ADAPTER, '--root', dImp, '--registry-id', 'codegraph@stage4', '--changed', 'src/x.mjs'], { encoding: 'utf8' });
  const obsImp = rImp.status === 0 ? JSON.parse(readFileSync(join(dImp, '.donegate/adapters/codegraph/observation.json'), 'utf8')) : null;
  const prop = obsImp ? propagateImpact({
    contracts: [
      { id: 'c-x', scope: ['src/x.mjs'] },
      { id: 'c-z', scope: ['src/z.mjs'] }
    ],
    functions: [{ id: 'fn-end', title: '末端场景', contracts: ['c-z'] }],
    changedFiles: obsImp.changedFiles,
    impactedFiles: obsImp.impactedFiles
  }) : null;
  c.check('传递影响面：codegraph 检出 y.mjs/z.mjs 并触发 engine 将 c-z 标 pending-recheck',
    rImp.status === 0 && obsImp && obsImp.cycleCount === 0 && obsImp.impactedFiles.includes('src/z.mjs') &&
    prop && prop.pendingRecheckIds.includes('c-z') && prop.affectedScenarios.some((s) => s.id === 'fn-end'),
    `exit=${rImp.status} obs=${JSON.stringify(obsImp)} err=${rImp.stderr}`);

  // 3. missing-codegraph：二进制缺失 → 必退 3
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', dImp, '--registry-id', 'codegraph@stage4', '--bin', '__no_such_codegraph_xyz__'], { encoding: 'utf8' });
  c.check('missing-codegraph：二进制缺失必退 3', rMiss.status === 3, `exit=${rMiss.status}`);

  // 4. truncated-output：喂入截断 JSON 或缺字段 → 必退 3 并报缺字段
  const truncPath = join(dImp, 'trunc-cycles.json');
  writeFileSync(truncPath, '{"count": 1');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', dImp, '--registry-id', 'codegraph@stage4', '--dry-run', '--raw-cycles', truncPath], { encoding: 'utf8' });
  c.check('truncated-output：截断 JSON 必退 3 并点名字段', rTrunc.status === 3 && /count|cycles/i.test(rTrunc.stderr), `exit=${rTrunc.status} err=${rTrunc.stderr}`);
  const missKeyPath = join(dImp, 'miss-key.json');
  writeFileSync(missKeyPath, JSON.stringify({ count: 0 }));
  const rMissKey = spawnSync(process.execPath, [ADAPTER, '--root', dImp, '--registry-id', 'codegraph@stage4', '--dry-run', '--raw-cycles', missKeyPath], { encoding: 'utf8' });
  c.check('missing-cycles-field：缺 cycles 必退 3 并点名 cycles', rMissKey.status === 3 && rMissKey.stderr.includes('cycles'), `exit=${rMissKey.status}`);

  // 5. invalid-registry-id：未登记 id → 必退 2
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', dImp, '--registry-id', 'unknown@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id：未登记 id 必退 2', rBadId.status === 2, `exit=${rBadId.status}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

c.summary('codegraph 适配器夹具');
process.exit(c.bad ? 1 : 0);
