import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../../../skill/assert.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ADAPTER = join(REPO, 'skill/adapters/schemathesis-fuzz.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'sch-adp-'));

const srv = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ pong: true }));
});

try {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const d = join(tmp, 'proj');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, '.gitignore'), '.donegate/\nraw-*.json\n');
  writeFileSync(join(d, 'adapters.registry.json'), readFileSync(join(REPO, 'adapters.registry.json'), 'utf8'));
  writeFileSync(join(d, 'openapi.json'), JSON.stringify({
    openapi: '3.0.3',
    info: { title: 'Ping', version: '1.0.0' },
    paths: { '/ping': { get: { responses: { '200': { description: 'ok' } } } } }
  }));
  spawnSync('git', ['-C', d, 'init', '-q']);
  spawnSync('git', ['-C', d, 'config', 'user.email', 's@local']);
  spawnSync('git', ['-C', d, 'config', 'user.name', 'S']);
  spawnSync('git', ['-C', d, 'add', '.']);
  spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  // 1. 对真实本地 HTTP 服务跑 Schemathesis fuzz（即使检出 TRACE /ping 异常也退 0 交核判）
  const rReal = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'schemathesis@stage4', '--url', `http://127.0.0.1:${port}`, '--max-examples', '3'], { encoding: 'utf8' });
  const claim = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/schemathesis/claim.json'), 'utf8')) : null;
  const obs = rReal.status === 0 ? JSON.parse(readFileSync(join(d, '.donegate/adapters/schemathesis/observation.json'), 'utf8')) : null;
  c.check('schemathesis 真实压测本地 API 并落盘严格九字段 (role=hard)',
    rReal.status === 0 && claim && Object.keys(claim).length === 9 && claim.role === 'hard' && obs && obs.operationsTotal === 1,
    rReal.stderr || rReal.stdout);

  // 2. 缺失二进制退 3
  const rMiss = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'schemathesis@stage4', '--bin', '__no_sch__'], { encoding: 'utf8' });
  c.check('missing-bin 退 3', rMiss.status === 3);

  // 3. 截断 JSON 退 3
  writeFileSync(join(d, 'raw-bad.json'), '{"operations":');
  const rTrunc = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'schemathesis@stage4', '--dry-run', '--raw-report', 'raw-bad.json'], { encoding: 'utf8' });
  c.check('truncated-json 退 3', rTrunc.status === 3);

  // 4. 未登记 registry-id 退 2
  const rBadId = spawnSync(process.execPath, [ADAPTER, '--root', d, '--registry-id', 'bad@stage4'], { encoding: 'utf8' });
  c.check('invalid-registry-id 退 2', rBadId.status === 2);
} finally {
  srv.close();
  rmSync(tmp, { recursive: true, force: true });
}
c.summary('schemathesis 适配器夹具');
process.exit(c.bad ? 1 : 0);
