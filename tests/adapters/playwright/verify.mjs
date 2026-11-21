import { mkdtempSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/playwright-e2e.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'pw-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'p@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'P']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  // 1. 真实 playwright --version + 新鲜报告（含 1 条 unexpected 仍退 0 交核判）
  const repOk = join(d, 'raw-ok.json');
  writeFileSync(repOk, JSON.stringify({
    stats: { expected: 3, unexpected: 1, flaky: 0, skipped: 0 },
    suites: [{ title: 'login.spec.ts', specs: [{ title: 'invalid password shows error', ok: false }] }]
  }));
  const future = new Date(Date.now() + 5000);
  utimesSync(repOk, future, future);
  const rOk = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'playwright@stage4', '--raw-report', 'raw-ok.json'], { encoding: 'utf8' });
  const claim = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/playwright/claim.json'), 'utf8')) : null;
  const obs = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/playwright/observation.json'), 'utf8')) : null;
  c.check('playwright 正常落盘严格九字段 (role=hard, unexpectedCount=1)',
    rOk.status === 0 && claim && Object.keys(claim).length === 9 && claim.role === 'hard' && obs && obs.unexpectedCount === 1,
    rOk.stderr);

  // 2. 陈旧报告（mtime <= HEAD）必退 3
  const past = new Date(Date.now() - 120000);
  utimesSync(repOk, past, past);
  const rStale = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'playwright@stage4', '--raw-report', 'raw-ok.json'], { encoding: 'utf8' });
  c.check('stale-report 退 3', rStale.status === 3);

  // 3. 缺失二进制退 3
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'playwright@stage4', '--bin', '__no_pw__'], { encoding: 'utf8' });
  c.check('missing-bin 退 3', rMiss.status === 3);

  // 4. 截断 JSON 退 3
  writeFileSync(join(d, 'raw-bad.json'), '{"stats":');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'playwright@stage4', '--dry-run', '--raw-report', 'raw-bad.json'], { encoding: 'utf8' });
  c.check('truncated-json 退 3', rTrunc.status === 3);

  // 5. 未登记 registry-id 退 2
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('playwright 适配器夹具');
process.exit(c.bad ? 1 : 0);
