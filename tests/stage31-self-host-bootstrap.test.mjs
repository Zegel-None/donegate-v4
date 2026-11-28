// @dg-private-only
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { evaluateGate0 } from '../runner/core/gate-checks.mjs';
import { runAutopilotGcAudit } from '../runner/dsh/autopilot/autopilot-gc.mjs';
import { executeProjectCampaignAutopilot } from '../runner/dsh/autopilot/campaign-autopilot.mjs';

const REPO_ROOT = resolve(import.meta.dirname, '..');

describe('Stage 31: self-hosting Stage 0 bootstrap, GC memory citation liveness, and batch cursor', () => {
  it('passes Gate 0 on live repository with updated INTENT.md and latest ADR hash', () => {
    const g0 = evaluateGate0(REPO_ROOT, null, []);
    expect(g0.ok).toBe(true);
    expect(g0.fails).toEqual([]);
  });

  it('validates roadmap-batches.json maps all 8 batches onto existing repository contracts within <=6 prod file budget', () => {
    const roadmap = JSON.parse(readFileSync(join(REPO_ROOT, 'roadmap-batches.json'), 'utf8'));
    expect(roadmap.targetModelBenchmark).toBe('deepseek-v4.1-flash-1017');
    expect(roadmap.batches.length).toBe(9);
    for (const b of roadmap.batches) {
      expect(Array.isArray(b.contracts) && b.contracts.length > 0).toBe(true);
      for (const cid of b.contracts) {
        const cPath = join(REPO_ROOT, 'contracts', cid, 'contract.json');
        const cJson = JSON.parse(readFileSync(cPath, 'utf8'));
        expect(cJson.id).toBe(cid);
      }
      if (Array.isArray(b.targetFiles)) {
        expect(b.targetFiles.length).toBeLessThanOrEqual(roadmap.selfHostingPolicy.maxProdFilesPerBatch);
      }
    }
  });

  it('verifies .donegate/memory file:line citations in runAutopilotGcAudit and catches stale line numbers', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dg-s31-gc-'));
    try {
      mkdirSync(join(tmp, 'src'), { recursive: true });
      mkdirSync(join(tmp, '.donegate', 'memory'), { recursive: true });
      writeFileSync(join(tmp, 'src', 'app.mjs'), 'export const a = 1;\nexport const b = 2;\n', 'utf8');
      writeFileSync(join(tmp, '.donegate', 'memory', '2026-11-28-valid.md'), '经验锚点 src/app.mjs:L1-L2 有效\n', 'utf8');

      const okRes = runAutopilotGcAudit(tmp, { checks: [] });
      expect(okRes.ok).toBe(true);
      expect(okRes.checks.find((c) => c.id === 'memory-citations')?.ok).toBe(true);

      writeFileSync(join(tmp, '.donegate', 'memory', '2026-11-28-stale.md'), '过期行号 src/app.mjs:L1-L99 越界\n', 'utf8');
      const badRes = runAutopilotGcAudit(tmp, { checks: [] });
      expect(badRes.ok).toBe(false);
      const memCheck = badRes.checks.find((c) => c.id === 'memory-citations');
      expect(memCheck?.ok).toBe(false);
      expect(memCheck?.staleFiles.length).toBe(1);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('runs optional runGcOnComplete hook when finalizing campaign autopilot', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dg-s31-camp-'));
    try {
      spawnSync('git', ['-C', tmp, 'init', '-q']);
      spawnSync('git', ['-C', tmp, 'config', 'user.email', 'dev@local']);
      spawnSync('git', ['-C', tmp, 'config', 'user.name', 'Dev']);
      mkdirSync(join(tmp, '.donegate', 'memory'), { recursive: true });
      writeFileSync(join(tmp, 'index.mjs'), 'export const ok = true;\n', 'utf8');
      writeFileSync(join(tmp, '.gitignore'), '.donegate/\n', 'utf8');
      spawnSync('git', ['-C', tmp, 'add', '.']);
      spawnSync('git', ['-C', tmp, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);
      writeFileSync(join(tmp, '.donegate', 'memory', 'note.md'), '有效引用 index.mjs:L1-L1\n', 'utf8');

      const noopPack = { id: 'pack-noop', name: '空跑流', nodes: [{ id: 'n1', tplId: 'tpl-prompt-gen', title: '步骤', x: 0, y: 0 }], links: [] };
      const res = await executeProjectCampaignAutopilot(tmp, {
        nodes: [{ id: 'comp-a', title: 'Comp A', scopePaths: ['index.mjs'] }],
        componentWorkflows: { 'comp-a': { mode: 'macro', baseMacroName: '流', pack: noopPack } },
        useWorktreeSandbox: false,
        runGcOnComplete: true,
        gcOptions: { checks: [] }
      }, {
        runAgentStep: async () => ({ exitCode: 0, detail: 'ok' })
      });
      expect(res.ok).toBe(true);
      expect(res.gcReport?.ok).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
