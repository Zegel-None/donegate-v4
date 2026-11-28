// @dg-private-only
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dispatchCommand } from '../runner/donegate.mjs';
import { buildDomWiringGraph, extractFileDomWiring } from '../runner/core/dom-wiring-graph.mjs';
import { normalizeFullstackRoutePath } from '../runner/core/dom-wiring-graph/fullstack-edges.mjs';
import { cmdCheckNode } from '../runner/core/node-micro-gate.mjs';
import { attachFixHints, resolveLintFixHint, scanWebDomInjectionHazards } from '../skill/lint-edit/remediation.mjs';
import { executeProjectCampaignAutopilot } from '../runner/dsh/autopilot/campaign-autopilot.mjs';
import { loadRejectedPatchesLedger } from '../runner/dsh/autopilot/ratchet-selector.mjs';

function createTempGitProject(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  spawnSync('git', ['-C', dir, 'init', '-q']);
  spawnSync('git', ['-C', dir, 'config', 'user.email', 'batch4@donegate.local']);
  spawnSync('git', ['-C', dir, 'config', 'user.name', 'Batch4Test']);
  dispatchCommand(['init', '.'], dir);
  spawnSync('git', ['-C', dir, 'add', '.']);
  spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'seed-init']);
  return dir;
}

describe('Stage 35 Batch 4: fullstack fetch/CSS wiring, CodeShield XSS remediation, ANTE & 1-hop callers, and bestTreeSha ratchet', () => {
  it('extracts bidirectional frontend fetch/EventSource/axios <-> backend route & CSS class edges and co-bundles them in donegate slice', () => {
    expect(normalizeFullstackRoutePath('https://example.local/api/orders/${orderId}?expand=1#top')).toBe('/api/orders/:param');
    expect(normalizeFullstackRoutePath('/logo.svg')).toBeNull();

    const dir = createTempGitProject('dg-b4-fullstack-');
    try {
      mkdirSync(join(dir, 'src/client'), { recursive: true });
      mkdirSync(join(dir, 'src/server'), { recursive: true });
      mkdirSync(join(dir, 'src/app/api/orders/stream'), { recursive: true });
      mkdirSync(join(dir, 'src/styles'), { recursive: true });
      mkdirSync(join(dir, 'src/other'), { recursive: true });

      const frontendCode = [
        'export async function loadOrdersBoard(orderId) {',
        "  const list = await fetch('/api/orders?status=open');",
        '  await axios.post(`/api/orders/${orderId}/cancel`, { reason: "user" });',
        "  const sse = new EventSource('/api/orders/stream');",
        '  return { list, sse };',
        '}',
        'export function OrdersView({ active }) {',
        '  return (',
        '    <section className="orders-board-shell flex p-4">',
        '      <span className={`order-status-pill ${active ? "is-live" : ""}`}>Live</span>',
        '    </section>',
        '  );',
        '}',
        ''
      ].join('\n');

      const backendExpressCode = [
        'export function mountOrderRoutes(router, app) {',
        "  router.get('/api/orders', (req, res) => res.json({ items: [] }));",
        "  app.post('/api/orders/:id/cancel', (req, res) => res.json({ cancelled: true }));",
        '}',
        ''
      ].join('\n');

      const nextStreamRouteCode = [
        'export async function GET() {',
        '  return new Response("data: ok\\n\\n", { status: 200 });',
        '}',
        ''
      ].join('\n');

      const ordersCss = [
        '/* .commented-fake-selector { color: red; } */',
        '.orders-board-shell {',
        '  padding: .75rem;',
        '  content: ".ignored-string-token";',
        '}',
        '@media (max-width: 768px) {',
        '  .order-status-pill.is-live { font-weight: 600; }',
        '}',
        ''
      ].join('\n');

      const unrelatedView = [
        'export function UnrelatedProfileCard() {',
        "  fetch('/api/profile/avatar');",
        '  return <div className="profile-avatar-card flex p-4">Profile</div>;',
        '}',
        ''
      ].join('\n');

      const unrelatedCss = '.profile-avatar-card { border-radius: 8px; }\n';

      writeFileSync(join(dir, 'src/index.mjs'), "export { mountOrderRoutes } from './server/orders-routes.mjs';\n", 'utf8');
      writeFileSync(join(dir, 'src/client/OrdersBoard.tsx'), frontendCode, 'utf8');
      writeFileSync(join(dir, 'src/server/orders-routes.mjs'), backendExpressCode, 'utf8');
      writeFileSync(join(dir, 'src/app/api/orders/stream/route.ts'), nextStreamRouteCode, 'utf8');
      writeFileSync(join(dir, 'src/styles/orders.css'), ordersCss, 'utf8');
      writeFileSync(join(dir, 'src/other/ProfileCard.tsx'), unrelatedView, 'utf8');
      writeFileSync(join(dir, 'src/styles/profile.css'), unrelatedCss, 'utf8');

      const rawMap = new Map([
        ['src/client/OrdersBoard.tsx', frontendCode],
        ['src/server/orders-routes.mjs', backendExpressCode],
        ['src/app/api/orders/stream/route.ts', nextStreamRouteCode],
        ['src/styles/orders.css', ordersCss],
        ['src/other/ProfileCard.tsx', unrelatedView],
        ['src/styles/profile.css', unrelatedCss]
      ]);

      const clientWiring = extractFileDomWiring(frontendCode, 'src/client/OrdersBoard.tsx');
      expect(clientWiring.apiRefs).toEqual(['/api/orders', '/api/orders/:param/cancel', '/api/orders/stream']);
      expect(clientWiring.cssRefs).toContain('orders-board-shell');
      expect(clientWiring.cssRefs).toContain('order-status-pill');
      expect(clientWiring.cssRefs).not.toContain('flex');

      const graph = buildDomWiringGraph(rawMap);
      const clientNeighbors = [...(graph.edges.get('src/client/OrdersBoard.tsx') || [])].sort();
      expect(clientNeighbors).toEqual([
        'src/app/api/orders/stream/route.ts',
        'src/server/orders-routes.mjs',
        'src/styles/orders.css'
      ]);
      expect(clientNeighbors).not.toContain('src/other/ProfileCard.tsx');
      expect(clientNeighbors).not.toContain('src/styles/profile.css');

      dispatchCommand(['contract', 'new', 'shop-fullstack', '--title', '全栈订单模块', '--scope', 'src/'], dir);

      // 聚焦后端路由时，donegate slice 自动把配对前端组件同包召回（防止改后端漏前端）
      const backendFocusRes = dispatchCommand(['slice', 'shop-fullstack', '--focus', 'src/server/orders-routes.mjs', '--json'], dir);
      expect(backendFocusRes.exitCode).toBe(0);
      const backendZeroHopPaths = backendFocusRes.capsule.zeroHopFiles.map((f) => f.path);
      expect(backendZeroHopPaths).toContain('src/server/orders-routes.mjs');
      expect(backendZeroHopPaths).toContain('src/client/OrdersBoard.tsx');
      expect(backendZeroHopPaths).not.toContain('src/other/ProfileCard.tsx');

      // 聚焦前端组件时，donegate slice 同时把后端 API 路由、Next 约定路由与配对 .css 样式同包召回
      const frontendFocusRes = dispatchCommand(['slice', 'shop-fullstack', '--focus', 'src/client/OrdersBoard.tsx', '--json'], dir);
      expect(frontendFocusRes.exitCode).toBe(0);
      const frontendZeroHopPaths = frontendFocusRes.capsule.zeroHopFiles.map((f) => f.path);
      expect(frontendZeroHopPaths).toContain('src/client/OrdersBoard.tsx');
      expect(frontendZeroHopPaths).toContain('src/server/orders-routes.mjs');
      expect(frontendZeroHopPaths).toContain('src/app/api/orders/stream/route.ts');
      expect(frontendZeroHopPaths).toContain('src/styles/orders.css');
      expect(frontendZeroHopPaths).not.toContain('src/styles/profile.css');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('scanWebDomInjectionHazards catches dynamic innerHTML/outerHTML/document.write/dangerouslySetInnerHTML while allowing static empty clearing', () => {
    const sampleWebCode = [
      '// panel.innerHTML = untrustedComment;',
      '/* document.write(commentedBlock); */',
      "panel.innerHTML = '';",
      'panel.innerHTML = "";',
      'panel.innerHTML = ``;',
      "panel.outerHTML = '';",
      'panel.textContent = userInput;',
      'panel.innerHTML = DOMPurify.sanitize(richBio);',
      'panel.innerHTML = "<div class=\\"row\\">" + userInput + "</div>";',
      'badge.outerHTML = `<span>${rawBadgeLabel}</span>`;',
      'document.write(location.search);',
      'const view = <article dangerouslySetInnerHTML={{ __html: rawHtmlBody }} />;'
    ].join('\n');

    const hazards = scanWebDomInjectionHazards(sampleWebCode, '/workspace/repo/src/ui/OrderRow.tsx');
    expect(hazards.map((h) => h.sink)).toEqual([
      'innerHTML',
      'outerHTML',
      'document.write',
      'dangerouslySetInnerHTML'
    ]);
    expect(hazards.map((h) => h.line)).toEqual([9, 10, 11, 12]);
    expect(hazards.every((h) => h.cweId === 'CWE-79')).toBe(true);
    expect(hazards[0].fixHint).toContain('textContent');
    expect(hazards[0].fixHint).toContain('createElement');

    // 非 Web 源码扩展名自动跳过，不产生误报
    expect(scanWebDomInjectionHazards('el.innerHTML = raw;', '/workspace/repo/docs/guide.md')).toEqual([]);

    // remediation 入口接线核验
    expect(resolveLintFixHint('C3:xss 未转义动态 DOM 注入 (/workspace/repo/a.js:L3)：innerHTML')).toContain('textContent');
    expect(resolveLintFixHint('检测到 dangerouslySetInnerHTML 风险')).toContain('JSX');
    expect(resolveLintFixHint('node.innerHTML = dynamicPayload;')).toContain('textContent');

    const enriched = attachFixHints(['M1 语法错误 (/workspace/repo/a.js)'], {
      sourceText: "el.innerHTML = '';\nel.innerHTML = untrustedName;\n",
      filePath: '/workspace/repo/a.js'
    });
    expect(enriched.length).toBe(2);
    expect(enriched[1].sink).toBe('innerHTML');
    expect(enriched[1].line).toBe(2);
    expect(enriched[1].fixHint).toContain('createElement');
  });

  it('check-node attaches 1-hop upstream caller signatures, ANTE expectation collision diagnostics, and minimal observation probe on failure', () => {
    const dir = createTempGitProject('dg-b4-microgate-');
    try {
      mkdirSync(join(dir, 'src/pricing'), { recursive: true });
      mkdirSync(join(dir, 'src/checkout'), { recursive: true });

      writeFileSync(
        join(dir, 'src/pricing/calc.mjs'),
        'export function computeOrderTotal(items, discountCents = 0) {\n  return items.reduce((s, x) => s + x.price, 0);\n}\n',
        'utf8'
      );
      writeFileSync(
        join(dir, 'src/checkout/handler.mjs'),
        [
          "import { computeOrderTotal } from '../pricing/calc.mjs';",
          'export async function submitCheckoutOrder(cartItems, couponCents) {',
          '  return { payable: computeOrderTotal(cartItems, couponCents) };',
          '}',
          ''
        ].join('\n'),
        'utf8'
      );

      dispatchCommand(['contract', 'new', 'pricing-core', '--title', '计价核心', '--scope', 'src/pricing/'], dir);
      dispatchCommand(['contract', 'new', 'checkout-api', '--title', '结算接口', '--scope', 'src/checkout/', '--depends-on', 'pricing-core'], dir);

      const cPath = join(dir, 'contracts/pricing-core/contract.json');
      const cDoc = JSON.parse(readFileSync(cPath, 'utf8'));
      cDoc.obligations = [
        {
          id: 'ob-base-sum',
          kind: 'command',
          command: 'node --input-type=module -e "import { computeOrderTotal } from \'./src/pricing/calc.mjs\'; if (computeOrderTotal([{price:100},{price:50}]) !== 150) process.exit(1);"',
          expect: { exitCode: 0 }
        },
        {
          id: 'ob-discount-apply',
          kind: 'command',
          command: 'node --input-type=module -e "import { computeOrderTotal } from \'./src/pricing/calc.mjs\'; if (computeOrderTotal([{price:100}], 30) !== 70) process.exit(1);"',
          expect: { exitCode: 0 }
        }
      ];
      writeFileSync(cPath, JSON.stringify(cDoc, null, 2) + '\n', 'utf8');
      spawnSync('git', ['-C', dir, 'add', '.']);
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'add pricing & checkout']);

      // 改动 calc.mjs 但仍漏减优惠券，携带 ANTE expectedPassingIds 运行 check-node
      writeFileSync(
        join(dir, 'src/pricing/calc.mjs'),
        'export function computeOrderTotal(items, discountCents = 0) {\n  const raw = items.reduce((s, x) => s + x.price, 0);\n  return raw;\n}\n',
        'utf8'
      );

      const failRes = cmdCheckNode(dir, {
        id: 'pricing-core',
        allowDirty: true,
        expectedPassingIds: ['ob-base-sum', 'ob-discount-apply']
      });
      expect(failRes.exitCode).toBe(1);
      expect(failRes.receipt.verdict).toBe('FAIL');
      expect(failRes.receipt.retryStreak).toBe(1);

      // 1) ANTE 动作前预期锚定对撞
      expect(failRes.receipt.anteAnchor.collision).toBe(true);
      expect(failRes.receipt.anteAnchor.unmetExpectedIds).toEqual(['ob-discount-apply']);
      expect(failRes.receipt.anteAnchor.actualPassingIds).toEqual(['ob-base-sum']);
      expect(failRes.receipt.fails.some((f) => f.includes('ANTE 预期锚定对撞失配'))).toBe(true);

      // 2) 一跳上游调用方导出签名摘要
      expect(Array.isArray(failRes.receipt.callerSignatures)).toBe(true);
      const checkoutCaller = failRes.receipt.callerSignatures.find((c) => c.file === 'src/checkout/handler.mjs');
      expect(checkoutCaller).toBeDefined();
      expect(checkoutCaller.importedSymbols).toContain('computeOrderTotal');
      expect(checkoutCaller.signatures.some((s) => s.includes('submitCheckoutOrder(cartItems, couponCents)'))).toBe(true);

      // 3) retryStreak >= 1 最小单点观测探针
      expect(failRes.receipt.observationProbe).toBeDefined();
      expect(failRes.receipt.observationProbe.failedObligationId).toBe('ob-discount-apply');
      expect(failRes.receipt.observationProbe.probeCommand).toContain('--trace-uncaught');

      // 修复实现后重跑：ANTE 预期吻合转绿，retryStreak 清零且不附冗余失败字段
      writeFileSync(
        join(dir, 'src/pricing/calc.mjs'),
        'export function computeOrderTotal(items, discountCents = 0) {\n  const raw = items.reduce((s, x) => s + x.price, 0);\n  return Math.max(0, raw - discountCents);\n}\n',
        'utf8'
      );
      const passRes = cmdCheckNode(dir, {
        id: 'pricing-core',
        allowDirty: true,
        expectedPassingIds: ['ob-base-sum', 'ob-discount-apply']
      });
      expect(passRes.exitCode).toBe(0);
      expect(passRes.receipt.anteAnchor.collision).toBe(false);
      expect(passRes.receipt.retryStreak).toBe(0);
      expect(passRes.receipt.callerSignatures).toBeUndefined();
      expect(passRes.receipt.observationProbe).toBeUndefined();

      // 反例：即使判据通过，若 ANTE 锚定了不存在的判据 ID，也必须触发对撞判红
      const ghostAnte = cmdCheckNode(dir, {
        id: 'pricing-core',
        allowDirty: true,
        expectedPassingIds: ['ob-base-sum', 'ob-hallucinated-id']
      });
      expect(ghostAnte.exitCode).toBe(1);
      expect(ghostAnte.receipt.anteAnchor.collision).toBe(true);
      expect(ghostAnte.receipt.anteAnchor.unknownExpectedIds).toEqual(['ob-hallucinated-id']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('campaign-autopilot maintains bestTreeSha via git write-tree, auto-rolls back on gate regression or syntax crash, and logs rejected patches', async () => {
    const dir = createTempGitProject('dg-b4-ratchet-');
    try {
      mkdirSync(join(dir, 'src/math'), { recursive: true });
      writeFileSync(
        join(dir, 'src/math/ops.mjs'),
        'export const add = () => 0;\nexport const mul = () => 0;\nexport const clampPos = () => -1;\n',
        'utf8'
      );
      spawnSync('git', ['-C', dir, 'add', '.']);
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'seed ops']);
      const initialCommitCount = Number(spawnSync('git', ['-C', dir, 'rev-list', '--count', 'HEAD'], { encoding: 'utf8' }).stdout.trim());

      const threeGatePack = {
        id: 'pack-math-ratchet',
        name: '三门禁棘轮验证工作流',
        nodes: [
          { id: 'n-agent', tplId: 'tpl-prompt-gen', title: '编码修复步骤', exec: { kind: 'agent_step' } },
          {
            id: 'g-add', title: '加法判据', cacheable: false,
            exec: { nodeArgs: ['--input-type=module', '-e', "import { add } from './src/math/ops.mjs'; process.exit(add(2, 3) === 5 ? 0 : 1);"] }
          },
          {
            id: 'g-mul', title: '乘法判据', cacheable: false,
            exec: { nodeArgs: ['--input-type=module', '-e', "import { mul } from './src/math/ops.mjs'; process.exit(mul(3, 4) === 12 ? 0 : 1);"] }
          },
          {
            id: 'g-clamp', title: '非负截断判据', cacheable: false,
            exec: { nodeArgs: ['--input-type=module', '-e', "import { clampPos } from './src/math/ops.mjs'; process.exit(clampPos(-5) === 0 ? 0 : 1);"] }
          }
        ],
        links: [
          { id: 'l1', fromNode: 'n-agent', toNode: 'g-add' },
          { id: 'l2', fromNode: 'g-add', toNode: 'g-mul' },
          { id: 'l3', fromNode: 'g-mul', toNode: 'g-clamp' }
        ]
      };

      const observedRounds = [];
      const campRes = await executeProjectCampaignAutopilot(dir, {
        campaignId: 'camp-ratchet-regress',
        useWorktreeSandbox: false,
        enforceDeps: false,
        maxSelfHealRounds: 2,
        nodes: [{ id: 'comp-math', title: '算子组件', scopePaths: ['src/math/'] }],
        componentWorkflows: { 'comp-math': { mode: 'custom', baseMacroName: '棘轮测试流', pack: threeGatePack } }
      }, {
        runAgentStep: async ({ round, workCwd, bestPassedGates, bestTreeSha, rejectedPatches, handoff }) => {
          const currentDisk = readFileSync(join(workCwd, 'src/math/ops.mjs'), 'utf8');
          observedRounds.push({ round, bestPassedGates, bestTreeSha, rejectedCount: rejectedPatches.length, currentDisk, handoff });
          if (round === 1) {
            // 第 1 轮：修好 add 与 mul（通过 2/3 道门禁），成为新的最佳快照
            writeFileSync(
              join(workCwd, 'src/math/ops.mjs'),
              'export const add = (a, b) => a + b;\nexport const mul = (a, b) => a * b;\nexport const clampPos = () => -1;\n',
              'utf8'
            );
            return { summary: 'round 1 fixed add and mul (2/3)' };
          }
          if (round === 2) {
            // 第 2 轮：错误重构把 add 与 mul 改坏（0/3 < 2）并留下多余临时文件，应触发自动回滚至第 1 轮最佳树！
            writeFileSync(join(workCwd, 'src/math/ops.mjs'), 'export const add = () => 999;\nexport const mul = () => 999;\nexport const clampPos = () => -9;\n', 'utf8');
            writeFileSync(join(workCwd, 'src/math/stray-bad.mjs'), 'export const bad = true;\n', 'utf8');
            return { summary: 'round 2 regressed gates to 0/3' };
          }
          // 第 3 轮：验证工作区已被自动还原为第 1 轮最佳树且无 stray-bad.mjs，在此基础上补齐 clampPos 全绿通关！
          expect(existsSync(join(workCwd, 'src/math/stray-bad.mjs'))).toBe(false);
          expect(currentDisk).toContain('a + b');
          writeFileSync(
            join(workCwd, 'src/math/ops.mjs'),
            'export const add = (a, b) => a + b;\nexport const mul = (a, b) => a * b;\nexport const clampPos = (n) => Math.max(0, n);\n',
            'utf8'
          );
          return { summary: 'round 3 completed all 3/3 from restored bestTreeSha' };
        }
      });

      expect(campRes.ok).toBe(true);
      expect(observedRounds.length).toBe(3);
      expect(observedRounds[2].bestPassedGates).toBe(2);
      expect(observedRounds[2].bestTreeSha).toMatch(/^[0-9a-f]{40}$/);
      expect(observedRounds[2].rejectedCount).toBe(1);
      expect(observedRounds[2].handoff).toContain('棘轮错题本');
      expect(campRes.componentReports[0].ratchetRollbacks).toBe(1);

      const ledgerPath = join(dir, '.donegate/runs/camp-ratchet-regress-rejected-patches.json');
      expect(existsSync(ledgerPath)).toBe(true);
      const ledger = loadRejectedPatchesLedger(dir, 'camp-ratchet-regress');
      expect(ledger.entries.length).toBe(1);
      expect(ledger.entries[0].bestPassedGates).toBe(2);
      expect(ledger.entries[0].candidatePassedGates).toBe(0);
      expect(ledger.entries[0].diffSummary).toContain('src/math/ops.mjs');

      // git write-tree 零提交污染验证：主分支无额外垃圾 commit
      const afterCommitCount = Number(spawnSync('git', ['-C', dir, 'rev-list', '--count', 'HEAD'], { encoding: 'utf8' }).stdout.trim());
      expect(afterCommitCount).toBe(initialCommitCount);

      // 场景 B：语法崩盘自动回滚保护
      const syntaxCrashRes = await executeProjectCampaignAutopilot(dir, {
        campaignId: 'camp-syntax-crash',
        useWorktreeSandbox: false,
        enforceDeps: false,
        maxSelfHealRounds: 0,
        nodes: [{ id: 'comp-syntax', title: '语法保护组件', scopePaths: ['src/math/'], baselinePassedGates: 3 }],
        componentWorkflows: { 'comp-syntax': { mode: 'custom', baseMacroName: '语法保护流', pack: threeGatePack } }
      }, {
        runAgentStep: async ({ workCwd }) => {
          writeFileSync(join(workCwd, 'src/math/ops.mjs'), 'export function brokenSyntax( {{{{\n', 'utf8');
          return { summary: 'wrote syntax error' };
        }
      });

      expect(syntaxCrashRes.ok).toBe(false);
      // 语法崩盘补丁已被自动回滚至最佳树，磁盘文件保持可解析的 3/3 正常实现
      const restoredSrc = readFileSync(join(dir, 'src/math/ops.mjs'), 'utf8');
      expect(restoredSrc).toContain('Math.max(0, n)');
      expect(restoredSrc).not.toContain('brokenSyntax');
      const syntaxLedger = loadRejectedPatchesLedger(dir, 'camp-syntax-crash');
      expect(syntaxLedger.entries.length).toBe(1);
      expect(syntaxLedger.entries[0].syntaxCrash).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
