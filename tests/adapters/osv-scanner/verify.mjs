import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/osv-vuln.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'osv-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  writeFileSync(join(d, 'package-lock.json'), JSON.stringify({ name: 't', lockfileVersion: 3, packages: {} }));
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'o@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'O']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  writeFileSync(join(d, 'raw-ok.json'), JSON.stringify({ results: [{ packages: [{ package: { name: 'qs', version: '6.15.1' }, vulnerabilities: [{ id: 'GHSA-1', summary: 'vuln' }] }] }] }));
  const rOk = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'osv-scanner@stage4', '--raw-report', 'raw-ok.json'], { encoding: 'utf8' });
  const claim = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/osv-scanner/claim.json'), 'utf8')) : null;
  const obs = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/osv-scanner/observation.json'), 'utf8')) : null;
  c.check('osv-scanner 发现漏洞仍退 0 落盘严格九字段交核判', rOk.status === 0 && claim && Object.keys(claim).length === 9 && obs.vulnCount === 1, rOk.stderr);
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'osv-scanner@stage4', '--bin', '__no_osv__'], { encoding: 'utf8' });
  c.check('missing-osv 退 3', rMiss.status === 3);
  writeFileSync(join(d, 'raw-bad.json'), '{"results":[');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'osv-scanner@stage4', '--dry-run', '--raw-report', 'raw-bad.json'], { encoding: 'utf8' });
  c.check('truncated-json 退 3', rTrunc.status === 3);
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('osv-scanner 适配器夹具');
process.exit(c.bad ? 1 : 0);
