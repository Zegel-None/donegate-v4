import { mkdtempSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/maestro-flow.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'maestro-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.xml\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'm@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'M']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  // 1. 真实调用本机 maestro --version + 新鲜 JUNIT XML 报告（含 1 条失败流仍退 0 交核判）
  const repXml = join(d, 'raw-ok.xml');
  writeFileSync(repXml, `<testsuites><testsuite name="maestro" tests="2" failures="1" errors="0" skipped="0">
  <testcase name="login-flow" classname="maestro"/>
  <testcase name="checkout-flow" classname="maestro"><failure message="button not visible"/></testcase>
</testsuite></testsuites>\n`);
  const future = new Date(Date.now() + 5000);
  utimesSync(repXml, future, future);
  const rOk = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'maestro@stage4', '--raw-report', 'raw-ok.xml'], { encoding: 'utf8' });
  const claim = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/maestro/claim.json'), 'utf8')) : null;
  const obs = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/maestro/observation.json'), 'utf8')) : null;
  c.check('maestro 真实解析 JUNIT XML 并落盘严格九字段 (role=hard, failureCount=1)',
    rOk.status === 0 && claim && Object.keys(claim).length === 9 && claim.role === 'hard' && obs && obs.failureCount === 1 && obs.failingFlows.includes('checkout-flow'),
    rOk.stderr);

  // 2. 陈旧报告（mtime <= HEAD）必退 3
  const past = new Date(Date.now() - 120000);
  utimesSync(repXml, past, past);
  const rStale = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'maestro@stage4', '--raw-report', 'raw-ok.xml'], { encoding: 'utf8' });
  c.check('stale-report 退 3', rStale.status === 3);

  // 3. 缺失二进制退 3
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'maestro@stage4', '--bin', '__no_maestro__'], { encoding: 'utf8' });
  c.check('missing-bin 退 3', rMiss.status === 3);

  // 4. 损坏 XML 退 3
  writeFileSync(join(d, 'raw-bad.xml'), '<broken>');
  const rBadXml = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'maestro@stage4', '--dry-run', '--raw-report', 'raw-bad.xml'], { encoding: 'utf8' });
  c.check('broken-xml 退 3', rBadXml.status === 3);

  // 5. 未登记 registry-id 退 2
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('maestro 适配器夹具');
process.exit(c.bad ? 1 : 0);
