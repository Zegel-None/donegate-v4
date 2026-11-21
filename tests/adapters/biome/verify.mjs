// biome 适配器必红夹具（Mortar Protocol v1.1 §七）
// 五组：① 真跑正样本 ② 映射反转必红（干净报告必须读成 0，脏报告必须读成非 0） ③ 上游缺失退 3 ④ 产物截断退 3 ⑤ 非法 registry-id 退 2
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/biome-lint.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'biome-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  // 故意留一处 biome 会报的可疑写法（== 比较），正样本必须读到非零
  writeFileSync(join(d, 'src.js'), 'export function eq(a, b) {\n  if (a == b) { return true }\n  return false\n}\n');
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'b@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'B']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  // ① 真跑：有诊断仍须退 0（业务违规不进退出码），且九字段与观测计数齐
  const rReal = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'biome@stage4'], { encoding: 'utf8' });
  const claim = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/biome/claim.json'), 'utf8')) : null;
  const obs = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/biome/observation.json'), 'utf8')) : null;
  c.check('真跑：九字段合法且读到非零诊断（业务违规不进退出码）',
    rReal.status === 0 && claim && Object.keys(claim).length === 9 && obs && (obs.errors + obs.warnings) >= 1,
    rReal.stderr);

  // ② 映射反转必红：干净报告读成 0，脏报告读成非 0（映射反了就必红）
  writeFileSync(join(d, 'raw-clean.json'), JSON.stringify({ summary: { errors: 0, warnings: 0, infos: 0, matches: 0 }, diagnostics: [], command: 'lint' }));
  const rClean = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'biome@stage4', '--dry-run', '--raw-report', 'raw-clean.json'], { encoding: 'utf8' });
  const cleanOut = rClean.stdout ? JSON.parse(rClean.stdout).observation : null;
  writeFileSync(join(d, 'raw-dirty.json'), JSON.stringify({ summary: { errors: 3, warnings: 1 }, diagnostics: [{ category: 'lint/a' }, { category: 'lint/a' }, { category: 'parse' }, { category: 'lint/b' }] }));
  const rDirty = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'biome@stage4', '--dry-run', '--raw-report', 'raw-dirty.json'], { encoding: 'utf8' });
  const dirtyOut = rDirty.stdout ? JSON.parse(rDirty.stdout).observation : null;
  c.check('映射反转必红：干净 0 / 脏 3 errors 且分类计数正确',
    rClean.status === 0 && rDirty.status === 0 && cleanOut && dirtyOut &&
    cleanOut.errors === 0 && cleanOut.diagnosticsCount === 0 &&
    dirtyOut.errors === 3 && dirtyOut.warnings === 1 && dirtyOut.byCategory['lint/a'] === 2);

  // ③ 上游缺失 → 3
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'biome@stage4', '--bin', '__no_biome__'], { encoding: 'utf8' });
  c.check('missing-bin 退 3', rMiss.status === 3, 'got ' + rMiss.status);

  // ④ 产物截断 → 3
  writeFileSync(join(d, 'raw-bad.json'), '{"summary":{"errors":');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'biome@stage4', '--dry-run', '--raw-report', 'raw-bad.json'], { encoding: 'utf8' });
  c.check('truncated-json 退 3', rTrunc.status === 3, 'got ' + rTrunc.status);

  // ⑤ 未登记 registry-id → 2
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2, 'got ' + rBadId.status);

  // 附：越权传参必须退 2
  const rStage = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'biome@stage4', '--stage', '4'], { encoding: 'utf8' });
  c.check('越权传 --stage 退 2', rStage.status === 2, 'got ' + rStage.status);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('biome 适配器夹具');
process.exit(c.bad ? 1 : 0);
