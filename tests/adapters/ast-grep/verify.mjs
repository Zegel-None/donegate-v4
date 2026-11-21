// ast-grep 适配器必红夹具（Mortar Protocol v1.1 §七）
// 五组：① 真跑命中 ② **退出码语义反转必红**（无命中退 1 必须读成 0，而不是 3） ③ 上游缺失退 3 ④ 产物截断退 3 ⑤ 非法 registry-id 退 2
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/ast-grep-scan.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'astgrep-adp-'));
try {
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  writeFileSync(join(d, 'app.js'), 'export function f(x) {\n  console.log(x)\n  return x\n}\n');
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 'a@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'A']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  // ① 真跑命中：console.log($$$A) 命中 1 处
  const rHit = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'ast-grep@stage4', '--pattern', 'console.log($$$A)'], { encoding: 'utf8' });
  const claim = rHit.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/ast-grep/claim.json'), 'utf8')) : null;
  const obs = rHit.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/ast-grep/observation.json'), 'utf8')) : null;
  c.check('真跑命中：九字段合法且 matchCount>=1、文件为相对路径',
    rHit.status === 0 && claim && Object.keys(claim).length === 9 && obs && obs.matchCount >= 1 && obs.files.every((f) => !/[A-Za-z]:\\/.test(f)),
    rHit.stderr);

  // ② 退出码语义反转必红：无命中时 ast-grep 退 1，适配器必须仍退 0 且 matchCount===0
  const rMissHit = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'ast-grep@stage4', '--pattern', 'while($$$A) { $$$B }'], { encoding: 'utf8' });
  const obs2 = rMissHit.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/ast-grep/observation.json'), 'utf8')) : null;
  c.check('退出码反转：无命中（上游退 1）适配器仍退 0 且 matchCount=0',
    rMissHit.status === 0 && obs2 && obs2.matchCount === 0,
    'got status=' + rMissHit.status + ' stderr=' + (rMissHit.stderr || '').slice(0, 120));

  // ③ 上游缺失 → 3
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'ast-grep@stage4', '--bin', '__no_astgrep__'], { encoding: 'utf8' });
  c.check('missing-bin 退 3', rMiss.status === 3, 'got ' + rMiss.status);

  // ④ 产物截断 → 3
  writeFileSync(join(d, 'raw-bad.json'), '[{"text":"x","range":');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'ast-grep@stage4', '--dry-run', '--raw-report', 'raw-bad.json'], { encoding: 'utf8' });
  c.check('truncated-json 退 3', rTrunc.status === 3, 'got ' + rTrunc.status);

  // ⑤ 未登记 registry-id → 2
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2, 'got ' + rBadId.status);

  // 附：缺 --pattern 退 2（调用方事故，不许静默兜底）
  const rNoPattern = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'ast-grep@stage4', '--pattern', ''], { encoding: 'utf8' });
  c.check('缺 --pattern 退 2', rNoPattern.status === 2, 'got ' + rNoPattern.status);
} finally { rmSync(tmp, { recursive: true, force: true }); }
c.summary('ast-grep 适配器夹具');
process.exit(c.bad ? 1 : 0);
