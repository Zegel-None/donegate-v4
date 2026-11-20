import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/dotenv-check.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'dotenv-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.txt\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  writeFileSync(join(d, '.env.example'), 'API_KEY=demo\nDB_URL=pg\n');
  writeFileSync(join(d, '.env'), 'DB_URL=local\nDB_URL=dup\n');
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'd@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'D']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  // 1. 真实运行 dotenv-linter 检出重复键与 .env.example 差异
  const rReal = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'dotenv-linter@stage4'], { encoding: 'utf8' });
  const claim = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/dotenv-linter/claim.json'), 'utf8')) : null;
  const obs = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/dotenv-linter/observation.json'), 'utf8')) : null;
  c.check('dotenv-linter 真实检出重复键并落盘严格九字段',
    rReal.status === 0 && claim && Object.keys(claim).length === 9 && obs && obs.lintIssueCount >= 1,
    rReal.stderr);

  // 2. 缺失二进制退 3
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'dotenv-linter@stage4', '--bin', '__no_dotenv__'], { encoding: 'utf8' });
  c.check('missing-bin 退 3', rMiss.status === 3);

  // 3. 空原始输出退 3
  writeFileSync(join(d, 'raw-empty.txt'), '  \n');
  const rEmpty = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'dotenv-linter@stage4', '--dry-run', '--raw-report', 'raw-empty.txt'], { encoding: 'utf8' });
  c.check('empty-report 退 3', rEmpty.status === 3);

  // 4. 未登记 registry-id 退 2
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('dotenv-linter 适配器夹具');
process.exit(c.bad ? 1 : 0);
