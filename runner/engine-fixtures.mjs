// runner/engine.mjs 的红测夹具：验证四层依赖链（§11.0/§11.1）、codegraph observation.json 消费、
// 既有「通过」主状态不篡改、A1→A4 路由、受影响业务场景与 G-08 冒烟要求、以及 retired 契约豁免。
// 用法：node runner/engine-fixtures.mjs
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../skill/assert.mjs';
import { propagateImpact, classifyBySpecTable, loadProjectGraph } from './engine.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(HERE, 'engine.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'engine-fix-'));

try {
  // 1. 构造 §11.0 四层依赖链：price-a → sum-b → format-c → checkout-d，外加无关契约 unrelated-u 与退役契约 retired-r
  const contracts = [
    { id: 'price-a', scope: ['src/price/'], dependsOn: [] },
    { id: 'sum-b', scope: ['src/sum/'], dependsOn: ['price-a'] },
    { id: 'format-c', scope: ['src/format/'], dependsOn: ['sum-b'] },
    { id: 'checkout-d', scope: ['src/checkout/'], dependsOn: ['format-c'] },
    { id: 'unrelated-u', scope: ['src/unrelated/'], dependsOn: [] },
    { id: 'retired-r', scope: ['src/price/'], dependsOn: ['price-a'], retired: { date: '2026-11-19', reason: '旧模块' } }
  ];
  const functions = [
    { id: 'fn-checkout', title: '结账流程', contracts: ['checkout-d'] },
    { id: 'fn-other', title: '其他流程', contracts: ['unrelated-u'] }
  ];
  const existingStates = {
    'format-c': { status: '通过', run: 'pass', teeth: 'killed' },
    'checkout-d': { status: '通过', run: 'pass', teeth: 'killed' }
  };

  const out = propagateImpact({
    contracts,
    functions,
    changedFiles: ['src/price/calc.mjs'],
    existingStates,
    materialRecords: [{ path: 'src/price/calc.mjs', sha256: 'a'.repeat(64) }]
  });

  c.check('自身代码变动 price-a → expired', out.expiredIds.includes('price-a'));
  c.check('直接依赖 sum-b → expired', out.expiredIds.includes('sum-b'));
  c.check('传递依赖 format-c 与 checkout-d → pendingRecheck', out.pendingRecheckIds.includes('format-c') && out.pendingRecheckIds.includes('checkout-d'));
  const dEntry = out.affectedContracts.find((x) => x.contractId === 'checkout-d');
  c.check('pending-recheck 保留「通过」主状态、不抹除历史证据、路由至 A4 且不计入通过数',
    dEntry && dEntry.status === '通过' && dEntry.subclass === 'A4' && dEntry.countsInPassCount === false && dEntry.historicalEvidencePreserved === true,
    JSON.stringify(dEntry));
  c.check('无关契约 unrelated-u 不受影响', !out.affectedContracts.some((x) => x.contractId === 'unrelated-u'));
  c.check('退役契约 retired-r 不进受影响列表', !out.affectedContracts.some((x) => x.contractId === 'retired-r'));
  c.check('受影响业务场景包含 fn-checkout 且不含 fn-other',
    out.affectedScenarios.some((s) => s.id === 'fn-checkout') && !out.affectedScenarios.some((s) => s.id === 'fn-other'));
  c.check('跨契约影响触发 G-08 冒烟要求 (smokeRequired=true)', out.smokeRequired === true);
  c.check('materialFingerprint 输出 64 位裸小写 hex', typeof out.materialFingerprint === 'string' && /^[0-9a-f]{64}$/.test(out.materialFingerprint));

  // 2. classification.json 权威核验
  c.check('分类表：pass + pendingRecheck=true + killed → A4 (counts=false)', (() => {
    const r = classifyBySpecTable({ run: 'pass', pendingRecheck: true, teeth: 'killed' });
    return r.subclass === 'A4' && r.counts === false;
  })());
  c.check('分类表：pass + pendingRecheck=false + killed → A1 (counts=true)', (() => {
    const r = classifyBySpecTable({ run: 'pass', pendingRecheck: false, teeth: 'killed' });
    return r.subclass === 'A1' && r.counts === true;
  })());

  // 3. 落盘目录 + CLI 消费 codegraph observation.json 测试
  const proj = join(tmp, 'proj');
  for (const ct of contracts) {
    mkdirSync(join(proj, 'contracts', ct.id), { recursive: true });
    writeFileSync(join(proj, 'contracts', ct.id, 'contract.json'), JSON.stringify(ct, null, 2));
  }
  mkdirSync(join(proj, 'functions'), { recursive: true });
  for (const fn of functions) writeFileSync(join(proj, 'functions', fn.id + '.json'), JSON.stringify(fn, null, 2));
  const obsPath = join(tmp, 'observation.json');
  writeFileSync(obsPath, JSON.stringify({
    changedFiles: ['src/price/calc.mjs'],
    impactedFiles: ['src/unrelated/helper.mjs'],
    cycleCount: 0,
    cycles: []
  }));
  const loaded = loadProjectGraph(proj);
  c.check('loadProjectGraph 读取全部契约与功能', loaded.contracts.length === 6 && loaded.functions.length === 2);

  const cliRes = spawnSync(process.execPath, [ENGINE, '--root', proj, '--observation', obsPath, '--json'], { encoding: 'utf8' });
  const cliJson = cliRes.status === 0 ? JSON.parse(cliRes.stdout) : null;
  c.check('CLI 消费 codegraph observation.json 将 unrelated-u 标为 pending-recheck',
    cliRes.status === 0 && cliJson && cliJson.pendingRecheckIds.includes('unrelated-u') && cliJson.affectedScenarios.some((s) => s.id === 'fn-other'),
    cliRes.stderr);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

c.summary('结果');
process.exit(c.bad ? 1 : 0);
