import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/jscpd-dup.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'jscpd-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'j@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'J']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  writeFileSync(join(d, 'raw-ok.json'), JSON.stringify({ duplicates: [{ firstFile: { name: 'a.mjs' }, secondFile: { name: 'b.mjs' }, lines: 12 }] }));
  const rOk = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'jscpd@stage4', '--raw-report', 'raw-ok.json'], { encoding: 'utf8' });
  const claim = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/jscpd/claim.json'), 'utf8')) : null;
  c.check('jscpd 正常落盘严格九字段 (role=soft)', rOk.status === 0 && claim && Object.keys(claim).length === 9 && claim.role === 'soft');
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'jscpd@stage4', '--bin', '__no_jscpd__'], { encoding: 'utf8' });
  c.check('missing-bin 退 3', rMiss.status === 3);
  writeFileSync(join(d, 'raw-bad.json'), '{"duplicates":[');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'jscpd@stage4', '--dry-run', '--raw-report', 'raw-bad.json'], { encoding: 'utf8' });
  c.check('truncated-json 退 3', rTrunc.status === 3);
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('jscpd 适配器夹具');
process.exit(c.bad ? 1 : 0);
