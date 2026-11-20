import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/knip-prune.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'knip-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  writeFileSync(join(d, 'package.json'), JSON.stringify({ name: 'kp-test', version: '1.0.0', type: 'module', dependencies: { lodash: '^4.17.21' } }, null, 2));
  writeFileSync(join(d, 'index.js'), 'export const ok = 1;\n');
  writeFileSync(join(d, 'dead.js'), 'export const dead = 2;\n');
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'k@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'K']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  // 1. 真实运行 knip 抓出 dead.js 与未用依赖 lodash
  const rReal = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'knip@stage4'], { encoding: 'utf8' });
  const claim = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/knip/claim.json'), 'utf8')) : null;
  const obs = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/knip/observation.json'), 'utf8')) : null;
  c.check('knip 真实扫描检出无用依赖与死文件并落盘九字段',
    rReal.status === 0 && claim && Object.keys(claim).length === 9 && obs && obs.unusedDepsCount >= 1 && obs.unusedFilesCount >= 1,
    rReal.stderr);

  // 2. 缺失二进制退 3
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'knip@stage4', '--bin', '__no_knip__'], { encoding: 'utf8' });
  c.check('missing-bin 退 3', rMiss.status === 3);

  // 3. 截断 JSON 退 3
  writeFileSync(join(d, 'raw-bad.json'), '{"issues":[');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'knip@stage4', '--dry-run', '--raw-report', 'raw-bad.json'], { encoding: 'utf8' });
  c.check('truncated-json 退 3', rTrunc.status === 3);

  // 4. 未登记 registry-id 退 2
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('knip 适配器夹具');
process.exit(c.bad ? 1 : 0);
