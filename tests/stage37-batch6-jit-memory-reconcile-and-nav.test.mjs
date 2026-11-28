// @dg-private-only
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { dispatchCommand } from '../runner/donegate.mjs';
import {
  MAX_MEMORY_BYTES,
  MAX_MEMORY_LINES,
  MEMORY_CATEGORIES,
  loadVerifiedJitMemories,
  matchesMemoryScopes,
  parseMemoryFrontmatter,
  validateMemoryPathWithinRoot,
  verifyMemoryCitations
} from '../runner/core/hermetic-capsule/jit-memory-loader.mjs';
import {
  SESSION_PHASES,
  isPidAlive,
  projectCampaignSessionState,
  reconcileAutopilotWorktreesAndPids
} from '../runner/dsh/autopilot/session-reconciler.mjs';
import { executeProjectCampaignAutopilot } from '../runner/dsh/autopilot/campaign-autopilot.mjs';
import { cmdInit } from '../runner/core/cmd-lifecycle.mjs';

const tempDirs = [];

function makeTempDir(prefix = 'dg-s37-b6-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function initGitWorkspace(dir) {
  spawnSync('git', ['-C', dir, 'init', '-q'], { encoding: 'utf8' });
  spawnSync('git', ['-C', dir, 'config', 'user.email', 'batch6@donegate.local'], { encoding: 'utf8' });
  spawnSync('git', ['-C', dir, 'config', 'user.name', 'Batch6Tester'], { encoding: 'utf8' });
  spawnSync('git', ['-C', dir, 'add', '.'], { encoding: 'utf8' });
  spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'seed'], { encoding: 'utf8' });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    try {
      rmSync(tempDirs.pop(), { recursive: true, force: true });
    } catch (err) {
      void err;
    }
  }
});

describe('Stage 37 Batch 6 · 读时验活记忆、无库工作树对账与导航热纠偏', () => {
  it('① 四分类 YAML 记忆按契约 scope 匹配挂载，失效 file:L999 锚点自动剔除，且不破坏 ## 4. 0-Hop 静态前缀', () => {
    expect(MEMORY_CATEGORIES).toEqual(['architecture', 'pitfall', 'convention', 'recipe']);
    expect(MAX_MEMORY_LINES).toBe(200);
    expect(MAX_MEMORY_BYTES).toBe(25_600);

    const parsed = parseMemoryFrontmatter([
      '---',
      'category: pitfall',
      'summary: "订单金额禁止浮点累加"',
      'scopes:',
      '  - src/order/',
      '---',
      '必须使用整数分计算，参见 `src/order/service.mjs:L1-L3`。'
    ].join('\n'));
    expect(parsed.validCategory).toBe(true);
    expect(parsed.category).toBe('pitfall');
    expect(parsed.scopes).toEqual(['src/order']);
    expect(matchesMemoryScopes(parsed.scopes, ['src/order/service.mjs'])).toBe(true);
    expect(matchesMemoryScopes(parsed.scopes, ['src/auth/'])).toBe(false);

    const ws = makeTempDir('dg-b6-mem-');
    cmdInit(ws);
    mkdirSync(join(ws, 'src/order'), { recursive: true });
    mkdirSync(join(ws, 'src/auth'), { recursive: true });
    writeFileSync(join(ws, 'src/order/service.mjs'), [
      'export function calcOrderCents(items) {',
      '  return items.reduce((sum, x) => sum + x.cents, 0);',
      '}',
      ''
    ].join('\n'));
    writeFileSync(join(ws, 'src/auth/login.mjs'), 'export function checkSession(tok) { return Boolean(tok); }\n');

    dispatchCommand(['contract', 'new', 'order-card', '--title', '订单模块', '--scope', 'src/order/'], ws);
    dispatchCommand(['contract', 'new', 'auth-card', '--title', '认证模块', '--scope', 'src/auth/'], ws);

    const baselineSlice = dispatchCommand(['slice', 'order-card', '--json'], ws);
    expect(baselineSlice.exitCode).toBe(0);
    const mdBefore = readFileSync(join(ws, '.donegate/capsules/order-card.capsule.md'), 'utf8');
    const prefixBefore = mdBefore.slice(0, mdBefore.indexOf('## 4. 0-Hop'));

    const memDir = join(ws, '.donegate/memory');
    mkdirSync(memDir, { recursive: true });
    writeFileSync(join(memDir, '01-arch.md'), [
      '---',
      'category: architecture',
      'scopes: [src/order/]',
      'summary: 订单聚合根边界',
      '---',
      '核心入口位于 `src/order/service.mjs:L1-L3`。'
    ].join('\n'));
    writeFileSync(join(memDir, '02-recipe.md'), [
      '---',
      'category: recipe',
      'scopes: []',
      'summary: 全局单测运行配方',
      '---',
      '认证辅助见 `src/auth/login.mjs:L1-L1`。'
    ].join('\n'));
    writeFileSync(join(memDir, '03-stale.md'), [
      '---',
      'category: pitfall',
      'scopes: [src/order/]',
      'summary: 已过期的旧行号笔记',
      '---',
      '旧实现位于 `src/order/service.mjs:L999`，禁止继续注入误导模型。'
    ].join('\n'));
    writeFileSync(join(memDir, '04-auth-only.md'), [
      '---',
      'category: convention',
      'scopes: [src/auth/]',
      'summary: 仅认证模块命中的令牌规范',
      '---',
      '认证检查位于 `src/auth/login.mjs:L1`。'
    ].join('\n'));

    const sliceWithMem = dispatchCommand(['slice', 'order-card', '--json'], ws);
    expect(sliceWithMem.exitCode).toBe(0);
    const mdAfter = readFileSync(join(ws, '.donegate/capsules/order-card.capsule.md'), 'utf8');
    const prefixAfter = mdAfter.slice(0, mdAfter.indexOf('## 4. 0-Hop'));
    expect(prefixAfter).toBe(prefixBefore);

    const pm = sliceWithMem.capsule.projectMemory;
    expect(pm.loadedCount).toBe(2);
    expect(pm.entries.map((e) => e.id)).toEqual(['01-arch', '02-recipe']);
    expect(pm.staleEvicted).toHaveLength(1);
    expect(pm.staleEvicted[0].id).toBe('03-stale');
    expect(pm.staleEvicted[0].misses[0]).toContain('src/order/service.mjs:L999');
    expect(mdAfter).toContain('订单聚合根边界');
    expect(mdAfter).toContain('全局单测运行配方');
    expect(mdAfter).not.toContain('已过期的旧行号笔记');
    expect(mdAfter).not.toContain('仅认证模块命中的令牌规范');
  });

  it('② 记忆目录穿越、软链逃逸与 200 行 / 25.6KB 上限守卫精准拦截', () => {
    const ws = makeTempDir('dg-b6-mem-sec-');
    const memDir = join(ws, '.donegate/memory');
    mkdirSync(memDir, { recursive: true });
    writeFileSync(join(ws, 'outside-secret.md'), 'TOP_SECRET_OUTSIDE_MEMORY\n');

    expect(validateMemoryPathWithinRoot(ws, '../outside-secret.md').ok).toBe(false);
    expect(validateMemoryPathWithinRoot(ws, '/workspace/repo/outside-secret.md').ok).toBe(false);
    expect(verifyMemoryCitations(ws, '越界引用 `../outside-secret.md:L1`').ok).toBe(false);

    let symlinkCreated = false;
    try {
      symlinkSync(join(ws, 'outside-secret.md'), join(memDir, 'escape-link.md'));
      symlinkCreated = true;
    } catch (err) {
      void err;
    }

    const hugeBody = Array.from({ length: 220 }, (_, i) => `规则行 ${i + 1}`).join('\n');
    writeFileSync(join(memDir, 'a-valid.md'), '---\ncategory: convention\nsummary: 正常短记忆\n---\n精简规则正文。\n');
    writeFileSync(join(memDir, 'b-oversized.md'), `---\ncategory: convention\nsummary: 超行数记忆\n---\n${hugeBody}\n`);

    const loaded = loadVerifiedJitMemories(ws, { scopes: ['src/'] });
    expect(loaded.entries.map((e) => e.id)).toEqual(['a-valid']);
    expect(loaded.budgetTruncated).toBe(true);
    expect(loaded.totalLines).toBeLessThanOrEqual(MAX_MEMORY_LINES);
    expect(loaded.totalBytes).toBeLessThanOrEqual(MAX_MEMORY_BYTES);
    if (symlinkCreated) {
      expect(loaded.blockedEntries.some((b) => b.file.includes('escape-link.md'))).toBe(true);
    }
  });

  it('③ 死进程 PID 对账自愈清理僵死锁、projectCampaignSessionState 纯函数折叠与挂机断点秒级续跑', async () => {
    const fakeProbe = (pid) => {
      if (pid === 4242) return true;
      const err = new Error('ESRCH');
      err.code = 'ESRCH';
      throw err;
    };
    expect(isPidAlive(4242, fakeProbe)).toBe(true);
    expect(isPidAlive(999991, fakeProbe)).toBe(false);

    const rawEvents = [
      { type: 'campaign_started', pid: 4242 },
      { type: 'node_enter', nodeId: 'comp-a', round: 1 },
      { type: 'gate_settled', nodeId: 'comp-a', exitCode: 1, passedGates: 1 },
      { type: 'node_enter', nodeId: 'comp-a', round: 2 },
      { type: 'gate_settled', nodeId: 'comp-a', exitCode: 0, bestPassedGates: 3 },
      { type: 'node_enter', nodeId: 'comp-b', round: 1 },
      { type: 'gate_settled', nodeId: 'comp-b', exitCode: 1, passedGates: 2 },
      { type: 'campaign_failed', failedComponentId: 'comp-b' }
    ];
    const snapshotBefore = JSON.stringify(rawEvents);
    const proj = projectCampaignSessionState(rawEvents);
    expect(JSON.stringify(rawEvents)).toBe(snapshotBefore);
    expect(proj).toEqual({
      phase: SESSION_PHASES.FAILED,
      completedNodeIds: ['comp-a'],
      failedNodeIds: ['comp-b'],
      activePid: null,
      retryCount: 1,
      bestPassedGates: 3
    });

    const ws = makeTempDir('dg-b6-reconcile-');
    cmdInit(ws);
    writeFileSync(join(ws, '.gitignore'), '.donegate/\n');
    mkdirSync(join(ws, 'src'), { recursive: true });
    writeFileSync(join(ws, 'src/a.mjs'), 'export const a = 1;\n');
    writeFileSync(join(ws, 'src/b.mjs'), 'export const b = 2;\n');
    initGitWorkspace(ws);

    mkdirSync(join(ws, '.donegate/runs/stale-run-1'), { recursive: true });
    writeFileSync(join(ws, '.donegate/runs/stale-run-1/lease.lock.json'), JSON.stringify({ pid: 999991 }));
    writeFileSync(join(ws, '.donegate/runs/stale-run-1/checkpoint.json'), JSON.stringify({
      runId: 'stale-run-1',
      state: 'RUNNING',
      pid: 999991,
      completedNodes: [{ nodeId: 'node-1', exitCode: 0 }]
    }, null, 2));
    mkdirSync(join(ws, '.donegate/autopilot'), { recursive: true });
    writeFileSync(join(ws, '.donegate/autopilot/campaign-camp-crash.json'), JSON.stringify({
      campaignId: 'camp-crash',
      state: 'RUNNING',
      activePid: 999991,
      completedComponentIds: ['comp-1']
    }, null, 2));
    writeFileSync(join(ws, '.donegate/autopilot/campaign-latest.json'), JSON.stringify({
      campaignId: 'camp-crash',
      state: 'RUNNING',
      activePid: 999991,
      completedComponentIds: ['comp-1']
    }, null, 2));

    const rec = reconcileAutopilotWorktreesAndPids(ws, { campaignId: 'camp-crash', killProbe: fakeProbe });
    expect(rec.ok).toBe(true);
    expect(rec.cleanedLocks).toContain('.donegate/runs/stale-run-1/lease.lock.json');
    expect(existsSync(join(ws, '.donegate/runs/stale-run-1/lease.lock.json'))).toBe(false);
    expect(rec.reconciledRuns).toHaveLength(1);
    expect(rec.reconciledRuns[0].deadPid).toBe(999991);
    expect(rec.recoveredCompletedComponentIds).toContain('comp-1');

    const executedIds = [];
    const passPack = {
      id: 'pack-fast',
      name: '秒级过门流',
      nodes: [{
        id: 'n-pass',
        title: '快检节点',
        exec: { kind: 'shell', cmd: 'node -e "process.exit(0)"' }
      }],
      links: []
    };
    const campRes = await executeProjectCampaignAutopilot(ws, {
      campaignId: 'camp-crash',
      killProbe: fakeProbe,
      enforceDeps: false,
      useWorktreeSandbox: false,
      nodes: [
        { id: 'comp-1', title: '已完成组件一', scopePaths: ['src/a.mjs'], nextIds: ['comp-2'] },
        { id: 'comp-2', title: '待续跑组件二', scopePaths: ['src/b.mjs'], nextIds: [] }
      ],
      componentWorkflows: {
        'comp-1': { mode: 'custom', baseMacroName: '流1', pack: passPack },
        'comp-2': { mode: 'custom', baseMacroName: '流2', pack: {
          ...passPack,
          nodes: [{ id: 'n-pass-2', title: '组件二快检', exec: { kind: 'shell', cmd: 'node -e "process.exit(0)"' } }]
        } }
      }
    }, {
      componentHooks: {
        'comp-1': { runAgentStep: async () => { executedIds.push('comp-1'); return { ok: true }; } },
        'comp-2': { runAgentStep: async () => { executedIds.push('comp-2'); return { ok: true }; } }
      }
    });
    expect(campRes.ok).toBe(true);
    expect(campRes.completedCount).toBe(2);
    expect(executedIds).not.toContain('comp-1');
    expect(campRes.sessionProjection.phase).toBe(SESSION_PHASES.COMPLETED);
  });
});
