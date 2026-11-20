import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/srclight-fresh.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'sl-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.txt\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'l@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'L']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  writeFileSync(join(d, 'raw-ok.txt'), 'Indexed 42 files, 0 stale\n');
  const rOk = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'srclight@stage4', '--raw-report', 'raw-ok.txt'], { encoding: 'utf8' });
  const claim = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/srclight/claim.json'), 'utf8')) : null;
  const obs = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/srclight/observation.json'), 'utf8')) : null;
  c.check('srclight 正常落盘严格九字段 (role=soft)', rOk.status === 0 && claim && Object.keys(claim).length === 9 && obs.indexedFiles === 42, rOk.stderr);
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'srclight@stage4', '--bin', '__no_sl__'], { encoding: 'utf8' });
  c.check('missing-srclight 退 3', rMiss.status === 3);
  writeFileSync(join(d, 'raw-empty.txt'), '   \n');
  const rEmpty = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'srclight@stage4', '--dry-run', '--raw-report', 'raw-empty.txt'], { encoding: 'utf8' });
  c.check('empty-output 退 3', rEmpty.status === 3);
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('srclight 适配器夹具');
process.exit(c.bad ? 1 : 0);
