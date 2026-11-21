import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/depcruise-arch.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'dc-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(join(d, 'src'), { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  // 适配器不再传 --no-config，夹具就必须带上配置，否则 depcruise 会因找不到配置而给不出 JSON。
  // 用 .cjs 是有意的：这样临时项目不需要 package.json type:module 也能被加载。
  writeFileSync(join(d, '.dependency-cruiser.cjs'), readFileSync(join(REPO, '.dependency-cruiser.cjs'), 'utf8'));
  writeFileSync(join(d, 'src/a.mjs'), 'import "./b.mjs";\nexport const a = 1;\n');
  writeFileSync(join(d, 'src/b.mjs'), 'export const b = 2;\n');
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'd@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'D']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  const rReal = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'depcruise@stage4', '--target', 'src'], { encoding: 'utf8' });
  const claim = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/depcruise/claim.json'), 'utf8')) : null;
  const obs = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/depcruise/observation.json'), 'utf8')) : null;
  c.check('depcruise 真实巡航模块并落盘严格九字段', rReal.status === 0 && claim && Object.keys(claim).length === 9 && obs.modulesCount >= 2, rReal.stderr);
  writeFileSync(join(d, 'raw-zero.json'), JSON.stringify({ modules: [], summary: { violations: [] } }));
  const rZero = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'depcruise@stage4', '--dry-run', '--raw-report', 'raw-zero.json'], { encoding: 'utf8' });
  c.check('0 模块空跑防假绿退 3', rZero.status === 3);
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'depcruise@stage4', '--bin', '__no_dc__'], { encoding: 'utf8' });
  c.check('missing-depcruise 退 3', rMiss.status === 3);
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('depcruise 适配器夹具');
process.exit(c.bad ? 1 : 0);
