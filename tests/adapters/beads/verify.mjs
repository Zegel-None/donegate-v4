import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/beads-order.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'beads-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'b@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'B']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  writeFileSync(join(d, 'raw-ok.json'), JSON.stringify([{ id: 'bd-1', title: '修核', priority: 1 }]));
  const rOk = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'beads@stage4', '--raw-ready', 'raw-ok.json'], { encoding: 'utf8' });
  const claim = rOk.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/beads/claim.json'), 'utf8')) : null;
  c.check('beads 正常解析并落盘严格九字段 (role=soft)', rOk.status === 0 && claim && Object.keys(claim).length === 9 && claim.role === 'soft');
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'beads@stage4', '--bin', '__no_bd__'], { encoding: 'utf8' });
  c.check('missing-bd 退 3', rMiss.status === 3);
  writeFileSync(join(d, 'raw-bad.json'), '[{"id":1');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'beads@stage4', '--dry-run', '--raw-ready', 'raw-bad.json'], { encoding: 'utf8' });
  c.check('truncated-json 退 3', rTrunc.status === 3);
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('Beads 适配器夹具');
process.exit(c.bad ? 1 : 0);
