// @dg-private-only — Stage 30 (Batch 4): 策略变更在途失配重算 + MCP 主权硬锁 + 深测/过夜工作流去占位 + Canary 20 例与 AST 检索评测单测
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { dispatchCommand } from '../runner/donegate.mjs';
import {
  FORBIDDEN_AGENT_MCP_MUTATIONS,
  buildDoneGateGovernanceArgv
} from '../runner/cockpit/adapters/donegate-mcp-tools.mjs';
import { cmdGovernanceFlow } from '../runner/dsh/autopilot/governance-flow-cli.mjs';
import {
  computeGovernancePolicyDigest,
  evaluateInFlightPolicyEffects,
  runAutopilotGcWithPolicySweep
} from '../runner/dsh/autopilot/policy-effects.mjs';
import { wfcCompileWorkflow, wfcSaveProjectOverlay } from '../runner/dsh/autopilot/workflow-compiler.mjs';
import {
  JUDGE_CANARY_CASES,
  MAX_CANARY_CLEAN_FPR,
  MIN_CANARY_DEFECT_RECALL,
  runJudgeCanaryEval
} from '../tools/judge-canary-eval.mjs';
import { computeSymbolRecallAtK, evaluateSymbolNavCases } from '../tools/cockpit-nav-eval.mjs';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const tempDirs = [];

function makeTempWorkspace(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    try {
      rmSync(tempDirs.pop(), { recursive: true, force: true, maxRetries: 3 });
    } catch (err) {
      void err;
    }
  }
});

describe('stage30: policyEffects recalculation, MCP sovereign lock, deep-verify workflows, Canary 20 & PolyBench AST recall', () => {
  it('1) computeGovernancePolicyDigest & evaluateInFlightPolicyEffects mark active contracts and verify packs stale on INTENT/CONSTRAINTS/Overlay change with zero false alarms when unchanged', () => {
    const ws = makeTempWorkspace('dg-s30-policy-');
    writeFileSync(join(ws, 'INTENT.md'), '# 项目意图\n保持账本一致性\n', 'utf8');
    writeFileSync(join(ws, 'CONSTRAINTS.md'), '# 工程约束\n退出码直读\n', 'utf8');
    mkdirSync(join(ws, 'contracts', 'c-active'), { recursive: true });
    mkdirSync(join(ws, 'contracts', 'c-retired'), { recursive: true });
    mkdirSync(join(ws, '.donegate', 'verify', 'c-active-pack-01'), { recursive: true });
    writeFileSync(join(ws, 'contracts', 'c-active', 'contract.json'), JSON.stringify({ id: 'c-active', title: '在途契约', retired: false }), 'utf8');
    writeFileSync(join(ws, 'contracts', 'c-retired', 'contract.json'), JSON.stringify({ id: 'c-retired', title: '已退役契约', retired: true }), 'utf8');

    const d0 = computeGovernancePolicyDigest(ws);
    const d0Repeat = computeGovernancePolicyDigest(ws);
    expect(d0).toEqual(d0Repeat);
    expect(d0.policyVersion).toHaveLength(64);

    // Unchanged policy -> zero false positives
    const unchanged = evaluateInFlightPolicyEffects(ws, d0, d0Repeat);
    expect(unchanged.policyChanged).toBe(false);
    expect(unchanged.status).toBe('clean');
    expect(unchanged.reasonCode).toBeNull();
    expect(unchanged.affectedContracts).toEqual([]);
    expect(unchanged.affectedVerifyPacks).toEqual([]);

    // Modify INTENT.md -> marks c-active and pending pack stale, ignores retired contract
    writeFileSync(join(ws, 'INTENT.md'), '# 项目意图\n新增实时对账硬目标\n', 'utf8');
    const d1 = computeGovernancePolicyDigest(ws);
    expect(d1.intentHash).not.toBe(d0.intentHash);
    expect(d1.constraintsHash).toBe(d0.constraintsHash);
    const effIntent = evaluateInFlightPolicyEffects(ws, d0, d1, { write: true });
    expect(effIntent.policyChanged).toBe(true);
    expect(effIntent.status).toBe('stale');
    expect(effIntent.reasonCode).toBe('policy-changed');
    expect(effIntent.changedFields).toEqual(['intentHash']);
    expect(effIntent.affectedContracts).toEqual([
      { contractId: 'c-active', status: 'stale', reasonCode: 'policy-changed', changedFields: ['intentHash'] }
    ]);
    expect(effIntent.affectedVerifyPacks).toEqual([
      { packId: 'c-active-pack-01', packPath: '.donegate/verify/c-active-pack-01', status: 'stale', reasonCode: 'policy-changed', changedFields: ['intentHash'] }
    ]);
    expect(existsSync(join(ws, '.donegate', 'policy-effects.json'))).toBe(true);

    // Modify CONSTRAINTS.md -> detects constraintsHash drift
    writeFileSync(join(ws, 'CONSTRAINTS.md'), '# 工程约束\n退出码直读 + 禁止隐式跳过\n', 'utf8');
    const d2 = computeGovernancePolicyDigest(ws);
    const effConstraints = evaluateInFlightPolicyEffects(ws, d1, d2);
    expect(effConstraints.changedFields).toEqual(['constraintsHash']);
    expect(effConstraints.affectedContracts[0].reasonCode).toBe('policy-changed');

    // Modify workflow Overlay via wfcSaveProjectOverlay -> detects overlayHash drift
    const savedOv = wfcSaveProjectOverlay(ws, 'dg-on-edit', {
      patchMode: { 'edit-js-oxlint': 'observe' }
    }, { actorRole: 'human', confirmedByHuman: true });
    expect(savedOv.ok).toBe(true);
    const d3 = computeGovernancePolicyDigest(ws);
    expect(d3.overlayHash).not.toBe(d2.overlayHash);
    const effOverlay = evaluateInFlightPolicyEffects(ws, d2, d3);
    expect(effOverlay.changedFields).toEqual(['overlayHash']);
    expect(effOverlay.status).toBe('stale');
  });

  it('2) donegate-mcp-tools hard-blocks all 5 FORBIDDEN_AGENT_MCP_MUTATIONS sovereign commands and allows read-only / local validation tools', () => {
    expect(FORBIDDEN_AGENT_MCP_MUTATIONS).toEqual(['freeze', 'promote', 'verify-apply', 'retire', 'overlay-confirm']);

    const forbiddenSamples = [
      ['freeze', {}],
      ['promote', {}],
      ['verify-apply', {}],
      ['retire', {}],
      ['overlay-confirm', {}],
      ['dg_freeze', {}],
      ['donegate_promote', {}],
      ['mcp__donegate__verify_apply', {}],
      ['dg_contract_freeze', {}],
      ['dg_flow_overlay_confirm', {}],
      ['dg_contract', { subcommand: 'freeze' }]
    ];
    for (const [toolName, args] of forbiddenSamples) {
      let caught = null;
      try {
        buildDoneGateGovernanceArgv(toolName, args);
      } catch (err) {
        caught = err;
      }
      expect(caught, `expected ${toolName} to throw sovereign lock error`).toBeInstanceOf(Error);
      expect(caught.code).toBe('HUMAN_AUTHORITY_DENIED');
      expect(caught.message).toContain('HUMAN_AUTHORITY_DENIED');
    }

    expect(buildDoneGateGovernanceArgv('dg_status', { tree: true })).toEqual({ ok: true, argv: ['status', '--tree'] });
    expect(buildDoneGateGovernanceArgv('dg_slice', { routerOnly: true })).toEqual({ ok: true, argv: ['slice', '--router-only'] });
    expect(buildDoneGateGovernanceArgv('dg_lint_edit', { files: ['src/demo.mjs'], json: true })).toEqual({
      ok: true,
      argv: ['lint-edit', '--json', '--', 'src/demo.mjs']
    });
    expect(buildDoneGateGovernanceArgv('dg_check_node', { nodeId: 'c1', receipt: true })).toEqual({
      ok: true,
      argv: ['check-node', '--receipt', '--', 'c1']
    });
    expect(buildDoneGateGovernanceArgv('dg_nonexistent_read', {})).toBeNull();
  });

  it('3) donegate CLI exposes verify auto-judge dispatch and documents verify auto-judge, catch [--focus-hint], and --tier A|B|ACH in --help', async () => {
    const helpRes = dispatchCommand(['--help'], REPO_ROOT);
    expect(helpRes.exitCode).toBe(0);
    expect(helpRes.stdout).toContain('--tier A|B|ACH');
    expect(helpRes.stdout).toContain('catch <id> [--focus-hint]');
    expect(helpRes.stdout).toContain('verify auto-judge <packDir> [--contract <id>] [--judges <cli1,cli2>]');

    const ws = makeTempWorkspace('dg-s30-cli-aj-');
    const mockJudgeScript = join(ws, 'mock-judge.mjs');
    writeFileSync(mockJudgeScript, [
      'process.stdout.write(JSON.stringify({',
      '  contractId: "c-cli", judge: "mock-cli-judge",',
      '  V1: "pass", V2: "pass", V3: "pass", V4: "pass", V5: "pass"',
      '}));'
    ].join('\n'), 'utf8');
    const packDir = join(ws, 'pack-c-cli');
    mkdirSync(packDir, { recursive: true });
    writeFileSync(join(packDir, 'MANIFEST.txt'), 'demo-manifest\n', 'utf8');

    const missingJudgeRes = await dispatchCommand(['verify', 'auto-judge', packDir, '--contract', 'c-cli'], ws);
    expect(missingJudgeRes.exitCode).toBe(3);

    const cliRun = spawnSync(process.execPath, [
      join(REPO_ROOT, 'runner', 'donegate.mjs'),
      'verify', 'auto-judge', packDir,
      '--contract', 'c-cli',
      '--judges', process.execPath,
      '--judge-args', mockJudgeScript,
      '--root', ws
    ], { encoding: 'utf8', windowsHide: true });
    expect(cliRun.status).toBe(0);
    const parsedOut = JSON.parse(cliRun.stdout.trim());
    expect(parsedOut.ok).toBe(true);
    expect(parsedOut.contractId).toBe('c-cli');
  });

  it('4) dg-overnight-ops ops-gc-audit and dg-deep-verify workflows contain zero status --json placeholders, pass end-to-end, and finish well under 60s', () => {
    const deepCompiled = wfcCompileWorkflow(REPO_ROOT, 'dg-deep-verify');
    expect(deepCompiled.ok).toBe(true);
    for (const node of deepCompiled.effectivePack.nodes) {
      expect(node.exec?.args).not.toEqual(['status', '--json']);
    }
    const judgeNode = deepCompiled.effectivePack.nodes.find((n) => n.id === 'dv-judge-consensus');
    expect(judgeNode.exec.scriptRel).toBe('tools/judge-canary-eval.mjs');
    expect(judgeNode.exec.requireFile).toBe('tools/judge-canary-eval.mjs');

    const t0 = Date.now();
    const deepRun = cmdGovernanceFlow(REPO_ROOT, ['run', 'dg-deep-verify', '--json']);
    const deepElapsedMs = Date.now() - t0;
    expect(deepRun.exitCode).toBe(0);
    expect(deepElapsedMs).toBeLessThan(60_000);
    const judgeExec = deepRun.results.find((r) => r.nodeId === 'dv-judge-consensus');
    expect(judgeExec.skipped).toBe(false);
    expect(judgeExec.exitCode).toBe(0);

    // Bare workspace (simulating public DoneGate bundle without tools/ or contracts/) skips private Canary cleanly & runs ops-gc-audit
    const bare = makeTempWorkspace('dg-s30-bare-flow-');
    writeFileSync(join(bare, 'INTENT.md'), '# Bare Intent\n', 'utf8');
    writeFileSync(join(bare, 'CONSTRAINTS.md'), '# Bare Constraints\n', 'utf8');

    const bareDeep = cmdGovernanceFlow(bare, ['run', 'dg-deep-verify', '--json']);
    expect(bareDeep.exitCode).toBe(0);
    expect(bareDeep.results.find((r) => r.nodeId === 'dv-judge-consensus')?.skipped).toBe(true);

    const tOps = Date.now();
    const bareOps = cmdGovernanceFlow(bare, ['run', 'dg-overnight-ops', '--json']);
    expect(Date.now() - tOps).toBeLessThan(60_000);
    expect(bareOps.exitCode).toBe(0);
    expect(existsSync(join(bare, '.donegate', 'runs', 'GC-REPORT.md'))).toBe(true);
    expect(existsSync(join(bare, '.donegate', 'policy-effects.json'))).toBe(true);

    const sweepDirect = runAutopilotGcWithPolicySweep(bare);
    expect(sweepDirect.ok).toBe(true);
    expect(sweepDirect.policyEffects.status).toBe('clean');
  });

  it('5) tools/judge-canary-eval.mjs passes 20 positive/negative Canary cases (defectRecall >= 0.85, cleanFPR <= 0.10) and fails exit 1 when bad judge is injected', async () => {
    expect(JUDGE_CANARY_CASES).toHaveLength(20);
    expect(JUDGE_CANARY_CASES.filter((c) => c.kind === 'defect')).toHaveLength(10);
    expect(JUDGE_CANARY_CASES.filter((c) => c.kind === 'clean')).toHaveLength(10);

    const okEval = await runJudgeCanaryEval();
    expect(okEval.ok).toBe(true);
    expect(okEval.exitCode).toBe(0);
    expect(okEval.defectRecall).toBeGreaterThanOrEqual(MIN_CANARY_DEFECT_RECALL);
    expect(okEval.cleanFalsePositiveRate).toBeLessThanOrEqual(MAX_CANARY_CLEAN_FPR);
    expect(okEval.defectRecall).toBe(1);
    expect(okEval.cleanFalsePositiveRate).toBe(0);
    expect(okEval.denoisedCleanCount).toBeGreaterThanOrEqual(5);

    // Negative 1: Rubber-stamp bad judge -> defectRecall drops to 0 -> must fail exit 1
    const rubberStamp = await runJudgeCanaryEval({
      judgeRunner: (ctx) => ({ contractId: ctx.contractId, V1: 'pass', V2: 'pass', V3: 'pass', V4: 'pass', V5: 'pass' })
    });
    expect(rubberStamp.ok).toBe(false);
    expect(rubberStamp.exitCode).toBe(1);
    expect(rubberStamp.defectRecall).toBe(0);

    // Negative 2: Judge returning fail WITHOUT executionTrace -> rejected by semi-formal proof check -> exit 1
    const traceLessJudge = await runJudgeCanaryEval({
      judgeRunner: (ctx) => ({ contractId: ctx.contractId, V1: { verdict: 'fail', reason: '无反例路径挑刺' }, V2: 'pass', V3: 'pass', V4: 'pass', V5: 'pass' })
    });
    expect(traceLessJudge.ok).toBe(false);
    expect(traceLessJudge.exitCode).toBe(1);

    // Negative 3: Without meta-judge second-pass denoising, nitpicky primary judge exceeds 10% clean FPR -> exit 1
    const unDenoised = await runJudgeCanaryEval({ metaJudgeRunner: null });
    expect(unDenoised.cleanFalsePositiveRate).toBeGreaterThan(MAX_CANARY_CLEAN_FPR);
    expect(unDenoised.ok).toBe(false);
    expect(unDenoised.exitCode).toBe(1);

    // CLI execution verification (green default & red bad-judge)
    const cliOk = spawnSync(process.execPath, [join(REPO_ROOT, 'tools', 'judge-canary-eval.mjs'), '--json'], { encoding: 'utf8', windowsHide: true });
    expect(cliOk.status).toBe(0);
    expect(JSON.parse(cliOk.stdout).ok).toBe(true);

    const cliBad = spawnSync(process.execPath, [join(REPO_ROOT, 'tools', 'judge-canary-eval.mjs'), '--bad-rubber-stamp'], { encoding: 'utf8', windowsHide: true });
    expect(cliBad.status).toBe(1);
  });

  it('6) tools/cockpit-nav-eval.mjs computes SWE-PolyBench set-based computeSymbolRecallAtK and multi-language (JS/TS/Python) evaluateSymbolNavCases', () => {
    expect(computeSymbolRecallAtK([], ['src/a.mjs::fnA'], 5)).toBe(0);
    expect(computeSymbolRecallAtK(['src/a.mjs::fnA'], [], 5)).toBe(0);

    const pred = [
      'runner\\core\\cbm-rank.mjs::personalizedPageRank',
      './runner/core/cbm-rank.mjs::personalizedPageRank',
      { file: 'src/service.ts', symbol: 'OrderEngine.settle' },
      'pkg/verifier.py# AuditRunner.check_proof'
    ];
    const gold = [
      'runner/core/cbm-rank.mjs::personalizedPageRank',
      'src/service.ts::OrderEngine.settle',
      'pkg/verifier.py::AuditRunner.check_proof',
      'pkg/verifier.py::AuditRunner.finalize'
    ];
    expect(computeSymbolRecallAtK(pred, gold, 1)).toBeCloseTo(1 / 4, 6);
    expect(computeSymbolRecallAtK(pred, gold, 2)).toBeCloseTo(2 / 4, 6);
    expect(computeSymbolRecallAtK(pred, gold, 5)).toBeCloseTo(3 / 4, 6);

    const cases = [
      {
        id: 'js-rank',
        language: 'js',
        goldSymbols: ['runner/core/cbm-rank.mjs::personalizedPageRank', 'runner/core/cbm-rank.mjs::scoreSeeds'],
        predictedSymbols: ['runner/core/cbm-rank.mjs::personalizedPageRank', 'runner/core/cbm-rank.mjs::scoreSeeds']
      },
      {
        id: 'ts-policy',
        goldSymbols: ['src/policy/effects.ts::evaluateEffects', 'src/policy/effects.ts::hashOverlay'],
        predictedSymbols: ['src/other.ts::noop', 'src/policy/effects.ts::evaluateEffects']
      },
      {
        id: 'py-verifier',
        goldSymbols: ['verifier/meta_judge.py::MetaJudge.filter_nitpick'],
        predictedSymbols: ['verifier/meta_judge.py::MetaJudge.filter_nitpick', 'verifier/other.py::helper']
      }
    ];

    const summary = evaluateSymbolNavCases(cases, { k: 5 });
    expect(summary.count).toBe(3);
    expect(summary.byLanguage.js.symbolRecallAt5).toBeCloseTo(1.0, 6);
    expect(summary.byLanguage.ts.symbolRecallAt5).toBeCloseTo(0.5, 6);
    expect(summary.byLanguage.python.symbolRecallAt5).toBeCloseTo(1.0, 6);
    expect(summary.symbolRecallAt5).toBeCloseTo((1.0 + 0.5 + 1.0) / 3, 6);
    expect(summary.symbolPrecisionAtK).toBeGreaterThan(0.5);
    expect(summary.symbolF1AtK).toBeGreaterThan(0.6);

    const ws = makeTempWorkspace('dg-s30-sym-cli-');
    const casesPath = join(ws, 'symbol-cases.json');
    writeFileSync(casesPath, JSON.stringify(cases, null, 2), 'utf8');
    const cliSym = spawnSync(process.execPath, [
      join(REPO_ROOT, 'tools', 'cockpit-nav-eval.mjs'),
      '--symbol-cases', casesPath,
      '--k', '5'
    ], { encoding: 'utf8', windowsHide: true });
    expect(cliSym.status).toBe(0);
    expect(JSON.parse(cliSym.stdout).count).toBe(3);
  });
});
