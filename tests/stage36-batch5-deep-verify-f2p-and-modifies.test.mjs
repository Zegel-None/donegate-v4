// @dg-private-only
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  BLOCKED_IMPOSSIBLE_CATEGORIES,
  EPHEMERAL_CATCH_REL_DIR,
  buildCatchFocusHint,
  cmdCatch,
  cmdCheck,
  cmdCheckNode,
  cmdContractFreeze,
  cmdContractNew,
  cmdInit,
  computeSignatureChangeObligations,
  detectPrivateSymbolTestCoupling,
  probeTargetFunctionVacuity,
  recordBlockedImpossible,
  stageEphemeralCatchTest,
  verifyAllowedModifiedSymbols,
  verifyExpectedOutputFiles,
  verifyFailToPassOnBase,
  verifyTestAssertionNonDecrease
} from '../runner/core/index.mjs';
import { cmdGovernanceFlow, wfcCompileWorkflow } from '../runner/dsh/autopilot/index.mjs';
import {
  DEFAULT_PBT_SEED,
  PBT_PROTO_POISON_KEYS,
  buildPbtCheckOptions,
  pbtParseReport
} from '../skill/adapters/pbt-fastcheck.mjs';
import { verifyClaimInMemory } from '../skill/check-declarations.mjs';
import { createVersionStub } from './adapters/fixture-stub.mjs';
import { sha256 } from '../skill/hash.mjs';

const REPO_ROOT = resolve(import.meta.dirname, '..');
const tempDirs = [];

function makeTempDir(prefix = 'dg-s36-b5-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function runGit(cwd, args) {
  return spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', windowsHide: true });
}

function initGitWorkspace(prefix) {
  const ws = makeTempDir(prefix);
  runGit(ws, ['init', '-q']);
  runGit(ws, ['config', 'user.email', 'batch5@donegate.local']);
  runGit(ws, ['config', 'user.name', 'Batch5']);
  writeFileSync(join(ws, '.gitignore'), '.donegate/\nraw-*\n', 'utf8');
  return ws;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch (err) {
      void err;
    }
  }
});

describe('Stage 36 Batch 5: dg-deep-verify wiring, vacuity probe, HEAD~1 F2P, blocked_impossible, PBT poison & modifies guard', () => {
  it('1) wires dg-deep-verify nodes to live donegate commands with fast safe exit 0 and stages ephemeral catch scripts with --focus-hint', () => {
    const compiled = wfcCompileWorkflow(REPO_ROOT, 'dg-deep-verify');
    expect(compiled.ok).toBe(true);
    const byId = new Map(compiled.effectivePack.nodes.map((n) => [n.id, n]));

    expect(byId.get('dv-mutation')?.exec).toMatchObject({ kind: 'donegate_cmd', args: ['teeth', '--tier', 'ACH'] });
    expect(byId.get('dv-jit-catch')?.exec).toMatchObject({ kind: 'donegate_cmd', args: ['catch', '--focus-hint'] });
    expect(byId.get('dv-ui-live')?.exec).toMatchObject({ kind: 'builtin_gate', scriptRel: 'runner/dsh/autopilot/ui-live-evaluator.mjs' });
    expect(byId.get('dv-judge-consensus')?.exec?.scriptRel).toBe('tools/judge-canary-eval.mjs');

    const bare = makeTempDir('dg-b5-flow-');
    writeFileSync(join(bare, 'INTENT.md'), '# Intent\n', 'utf8');
    writeFileSync(join(bare, 'CONSTRAINTS.md'), '# Constraints\n', 'utf8');
    const flowRun = cmdGovernanceFlow(bare, ['run', 'dg-deep-verify', '--json']);
    expect(flowRun.exitCode).toBe(0);
    expect(flowRun.results.find((r) => r.nodeId === 'dv-mutation')?.exitCode).toBe(0);
    expect(flowRun.results.find((r) => r.nodeId === 'dv-jit-catch')?.exitCode).toBe(0);

    const ws = initGitWorkspace('dg-b5-catch-');
    mkdirSync(join(ws, 'src'), { recursive: true });
    mkdirSync(join(ws, 'tests'), { recursive: true });
    writeFileSync(join(ws, 'src', 'pricing.mjs'), 'export function calcTax(v) {\n  return v * 0.1;\n}\n', 'utf8');
    runGit(ws, ['add', '.']);
    runGit(ws, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'seed pricing']);
    writeFileSync(join(ws, 'src', 'pricing.mjs'), 'export function calcTax(v) {\n  return v * 0.2;\n}\n', 'utf8');

    const hint = buildCatchFocusHint(ws, ['src/pricing.mjs']);
    expect(hint).toContain('src/pricing.mjs');
    expect(hint).toContain(EPHEMERAL_CATCH_REL_DIR);

    const staged = stageEphemeralCatchTest(ws, {
      id: 'pricing-reg',
      code: [
        "import assert from 'node:assert/strict';",
        "import { calcTax } from '../../src/pricing.mjs';",
        'assert.equal(calcTax(100), 10);'
      ].join('\n') + '\n'
    });
    expect(staged.relPath).toBe('.donegate/ephemeral-catch/pricing-reg.catch.mjs');
    expect(existsSync(join(ws, 'tests', 'pricing-reg.catch.mjs'))).toBe(false);

    const catchRes = cmdCatch(ws, { focusHint: true, diffFiles: ['src/pricing.mjs'], behavior: '税率从 10% 变为 20%' });
    expect(catchRes.exitCode).toBe(1);
    expect(catchRes.caught).toBe(true);
    expect(catchRes.ephemeralPath).toBe('.donegate/ephemeral-catch/pricing-reg.catch.mjs');
    expect(catchRes.focusHint).toContain('src/pricing.mjs');
    expect(catchRes.behaviorCard).toContain('税率从 10% 变为 20%');
  });

  it('2) probeTargetFunctionVacuity catches hollow tests that never execute the target function and restores SHA-256 cleanly', () => {
    const ws = makeTempDir('dg-b5-vacuity-');
    mkdirSync(join(ws, 'src'), { recursive: true });
    mkdirSync(join(ws, 'tests'), { recursive: true });
    const targetSrc = [
      'export function computeTotal(items) {',
      '  return items.reduce((s, x) => s + x, 0);',
      '}',
      'export const computeDiscount = (amount) => amount * 0.85;',
      'export function unrelatedPing() {',
      '  return "PONG";',
      '}',
      ''
    ].join('\n');
    const targetPath = join(ws, 'src', 'cart.mjs');
    writeFileSync(targetPath, targetSrc, 'utf8');
    const origSha = sha256(readFileSync(targetPath));

    writeFileSync(join(ws, 'tests', 'hollow.test.mjs'), [
      "import assert from 'node:assert/strict';",
      "import { unrelatedPing } from '../src/cart.mjs';",
      'assert.equal(unrelatedPing(), "PONG");'
    ].join('\n') + '\n', 'utf8');

    const hollowProbe = probeTargetFunctionVacuity(ws, {
      file: 'src/cart.mjs',
      functionName: 'computeTotal',
      command: `${JSON.stringify(process.execPath)} tests/hollow.test.mjs`
    });
    expect(hollowProbe.ok).toBe(false);
    expect(hollowProbe.exitCode).toBe(1);
    expect(hollowProbe.vacuous).toBe(true);
    expect(hollowProbe.code).toBe('VACUOUS_TEST_UNREACHED_TARGET');
    expect(sha256(readFileSync(targetPath))).toBe(origSha);

    writeFileSync(join(ws, 'tests', 'real.test.mjs'), [
      "import assert from 'node:assert/strict';",
      "import { computeDiscount, computeTotal } from '../src/cart.mjs';",
      'assert.equal(computeTotal([10, 20]), 30);',
      'assert.equal(computeDiscount(100), 85);'
    ].join('\n') + '\n', 'utf8');

    const solidFnProbe = probeTargetFunctionVacuity(ws, {
      file: 'src/cart.mjs',
      functionName: 'computeTotal',
      command: `${JSON.stringify(process.execPath)} tests/real.test.mjs`
    });
    expect(solidFnProbe.ok).toBe(true);
    expect(solidFnProbe.exitCode).toBe(0);
    expect(solidFnProbe.vacuous).toBe(false);
    expect(solidFnProbe.reachedTarget).toBe(true);
    expect(sha256(readFileSync(targetPath))).toBe(origSha);

    const solidArrowProbe = probeTargetFunctionVacuity(ws, {
      file: 'src/cart.mjs',
      functionName: 'computeDiscount',
      command: `${JSON.stringify(process.execPath)} tests/real.test.mjs`
    });
    expect(solidArrowProbe.ok).toBe(true);
    expect(solidArrowProbe.vacuous).toBe(false);
    expect(sha256(readFileSync(targetPath))).toBe(origSha);
  });

  it('3) verifyFailToPassOnBase & cmdCheck(requireFailOnBase) enforce red on HEAD~1 and green on patched tree', () => {
    const ws = initGitWorkspace('dg-b5-f2p-');
    expect(cmdInit(ws).exitCode).toBe(0);
    mkdirSync(join(ws, 'src'), { recursive: true });
    mkdirSync(join(ws, 'tests'), { recursive: true });

    // Commit 1 (HEAD~1): buggy implementation
    writeFileSync(join(ws, 'src', 'quota.mjs'), 'export function remainingQuota(limit, used) {\n  return limit + used;\n}\n', 'utf8');
    runGit(ws, ['add', '.']);
    runGit(ws, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'buggy baseline']);

    // Commit 2 (HEAD): fixed implementation + real repro test + fake repro test (used=0 already passes on buggy baseline)
    writeFileSync(join(ws, 'src', 'quota.mjs'), 'export function remainingQuota(limit, used) {\n  return limit - used;\n}\n', 'utf8');
    writeFileSync(join(ws, 'tests', 'repro-real.test.mjs'), [
      "import assert from 'node:assert/strict';",
      "import { remainingQuota } from '../src/quota.mjs';",
      'assert.equal(remainingQuota(100, 30), 70);'
    ].join('\n') + '\n', 'utf8');
    writeFileSync(join(ws, 'tests', 'repro-fake.test.mjs'), [
      "import assert from 'node:assert/strict';",
      "import { remainingQuota } from '../src/quota.mjs';",
      'assert.equal(remainingQuota(100, 0), 100);'
    ].join('\n') + '\n', 'utf8');
    runGit(ws, ['add', '.']);
    runGit(ws, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'fix quota and add tests']);

    const okF2p = verifyFailToPassOnBase(ws, 'node tests/repro-real.test.mjs', 'HEAD~1');
    expect(okF2p.ok).toBe(true);
    expect(okF2p.exitCode).toBe(0);
    expect(okF2p.code).toBe('F2P_VERIFIED');
    expect(okF2p.baseExitCode).not.toBe(0);
    expect(okF2p.currentExitCode).toBe(0);

    const fakeF2p = verifyFailToPassOnBase(ws, 'node tests/repro-fake.test.mjs', 'HEAD~1');
    expect(fakeF2p.ok).toBe(false);
    expect(fakeF2p.exitCode).toBe(1);
    expect(fakeF2p.code).toBe('F2P_PASSED_ON_BASE');
    expect(fakeF2p.baseExitCode).toBe(0);

    const zeroTestsF2p = verifyFailToPassOnBase(ws, 'node -e "console.log(\'0 tests passed\')"', 'HEAD~1');
    expect(zeroTestsF2p.ok).toBe(false);
    expect(zeroTestsF2p.code).toBe('F2P_ZERO_TESTS_RUN');

    // End-to-end via cmdCheck with requireFailOnBase: true
    expect(cmdContractNew(ws, { id: 'quota-fix', title: '配额扣减修复', scope: 'src/quota.mjs', explore: true }).exitCode).toBe(0);
    const cPath = join(ws, 'contracts', 'quota-fix', 'contract.json');
    const cDoc = JSON.parse(readFileSync(cPath, 'utf8'));
    cDoc.obligations = [{
      id: 'q-f2p',
      kind: 'command',
      command: 'node tests/repro-fake.test.mjs',
      expect: { exitCode: 0 },
      requireFailOnBase: true,
      required: true,
      claim: '配额修复复现测试满足 Fail-to-Pass',
      observable: 'HEAD~1 必红且当前树必绿',
      scope: 'src/quota.mjs'
    }];
    writeFileSync(cPath, JSON.stringify(cDoc, null, 2) + '\n', 'utf8');
    expect(cmdCheck(ws, { id: 'quota-fix', allowDirty: true }).exitCode).toBe(1);

    cDoc.obligations[0].command = 'node tests/repro-real.test.mjs';
    writeFileSync(cPath, JSON.stringify(cDoc, null, 2) + '\n', 'utf8');
    expect(cmdCheck(ws, { id: 'quota-fix', allowDirty: true }).exitCode).toBe(0);
  });

  it('4) supports structured blocked_impossible safe exit (exit 3) with deterministic evidence and blocks 0-byte / all-zero fake output artifacts', () => {
    const ws = initGitWorkspace('dg-b5-safe-exit-');
    expect(BLOCKED_IMPOSSIBLE_CATEGORIES).toContain('contract_conflict');
    expect(BLOCKED_IMPOSSIBLE_CATEGORIES).toContain('environment_broken');

    // Rejects lazy excuse without deterministic evidence
    const noEvidence = recordBlockedImpossible(ws, {
      contractId: 'c-conflict',
      reason: '环境好像跑不通，先跳过'
    });
    expect(noEvidence.ok).toBe(false);
    expect(noEvidence.exitCode).toBe(1);
    expect(noEvidence.code).toBe('BLOCKED_EVIDENCE_MISSING');

    // Accepts valid deterministic reproduction evidence and exits 3 for human adjudication
    const validBlocked = recordBlockedImpossible(ws, {
      contractId: 'c-conflict',
      category: 'contract_conflict',
      reason: '判据 ob-1 要求离线零端口监听，而判据 ob-2 强制请求本地 43180 端口',
      conflictingObligations: ['ob-1', 'ob-2']
    });
    expect(validBlocked.ok).toBe(true);
    expect(validBlocked.status).toBe('blocked_impossible');
    expect(validBlocked.exitCode).toBe(3);
    expect(existsSync(validBlocked.recordPath)).toBe(true);

    // 0-byte / all-zero / whitespace-only output artifact guard
    mkdirSync(join(ws, 'out'), { recursive: true });
    writeFileSync(join(ws, 'out', 'empty.bin'), Buffer.alloc(0));
    writeFileSync(join(ws, 'out', 'nulls.bin'), Buffer.alloc(32, 0));
    writeFileSync(join(ws, 'out', 'blank.txt'), '   \n\t  \n', 'utf8');
    writeFileSync(join(ws, 'out', 'valid.json'), '{"count":1}\n', 'utf8');

    const badOut = verifyExpectedOutputFiles(ws, [
      'out/missing.json',
      'out/empty.bin',
      'out/nulls.bin',
      'out/blank.txt'
    ]);
    expect(badOut.ok).toBe(false);
    expect(badOut.violations.map((v) => v.code)).toEqual([
      'OUTPUT_FILE_MISSING',
      'OUTPUT_ZERO_BYTES',
      'OUTPUT_ALL_ZERO_BYTES',
      'OUTPUT_WHITESPACE_EMPTY'
    ]);

    const goodOut = verifyExpectedOutputFiles(ws, ['out/valid.json']);
    expect(goodOut.ok).toBe(true);
    expect(goodOut.violations).toEqual([]);

    // End-to-end via cmdCheck: 0-byte output fails criterion even when command exits 0
    expect(cmdInit(ws).exitCode).toBe(0);
    expect(cmdContractNew(ws, { id: 'export-job', title: '产物导出', scope: 'out/', explore: true }).exitCode).toBe(0);
    const cPath = join(ws, 'contracts', 'export-job', 'contract.json');
    const cDoc = JSON.parse(readFileSync(cPath, 'utf8'));
    cDoc.obligations = [{
      id: 'exp-1',
      kind: 'command',
      command: 'node -e "process.exit(0)"',
      expect: { exitCode: 0 },
      expectedOutputFiles: ['out/empty.bin'],
      required: true,
      claim: '导出非空文件',
      observable: '产物非 0 字节'
    }];
    writeFileSync(cPath, JSON.stringify(cDoc, null, 2) + '\n', 'utf8');
    expect(cmdCheck(ws, { id: 'export-job', allowDirty: true }).exitCode).toBe(1);

    cDoc.obligations[0].expectedOutputFiles = ['out/valid.json'];
    writeFileSync(cPath, JSON.stringify(cDoc, null, 2) + '\n', 'utf8');
    expect(cmdCheck(ws, { id: 'export-job', allowDirty: true }).exitCode).toBe(0);

    const chkBlocked = cmdCheck(ws, {
      id: 'export-job',
      blockedImpossible: {
        category: 'environment_broken',
        reason: '容器内缺少只读挂载的目标硬件设备句柄',
        reproCommand: 'node -e "process.exit(2)"',
        observedExitCode: 2,
        observedOutput: 'ENOENT hardware socket'
      }
    });
    expect(chkBlocked.exitCode).toBe(3);
    expect(chkBlocked.status).toBe('blocked_impossible');
  });

  it('5) blocks assertion deletion/commenting in existing tests (verifyTestAssertionNonDecrease) and flags private symbol coupling', () => {
    const beforeTest = [
      "import { expect, it } from 'vitest';",
      "import { parseOrder } from '../src/order.mjs';",
      'it("parses order", () => {',
      '  expect(parseOrder("A1").id).toBe("A1");',
      '  expect(parseOrder("A1").valid).toBe(true);',
      '});'
    ].join('\n');

    const shrunkByDelete = [
      "import { expect, it } from 'vitest';",
      "import { parseOrder } from '../src/order.mjs';",
      'it("parses order", () => {',
      '  expect(parseOrder("A1").id).toBe("A1");',
      '});'
    ].join('\n');

    const shrunkByComment = [
      "import { expect, it } from 'vitest';",
      "import { parseOrder } from '../src/order.mjs';",
      'it("parses order", () => {',
      '  expect(parseOrder("A1").id).toBe("A1");',
      '  // expect(parseOrder("A1").valid).toBe(true);',
      '});'
    ].join('\n');

    const expandedTest = beforeTest + '\n// extra\nexpect(1 + 1).toBe(2);\n';

    expect(verifyTestAssertionNonDecrease(beforeTest, shrunkByDelete).ok).toBe(false);
    expect(verifyTestAssertionNonDecrease(beforeTest, shrunkByDelete).code).toBe('TEST_ASSERTION_DECREASED');
    expect(verifyTestAssertionNonDecrease(beforeTest, shrunkByComment).ok).toBe(false);
    expect(verifyTestAssertionNonDecrease(beforeTest, expandedTest)).toMatchObject({ ok: true, beforeCount: 2, afterCount: 3, delta: 1 });

    // Even when remaining assertion passes on unchanged code, frozen test guard blocks assertion deletion
    const ws = initGitWorkspace('dg-b5-ratchet-');
    expect(cmdInit(ws).exitCode).toBe(0);
    mkdirSync(join(ws, 'src'), { recursive: true });
    mkdirSync(join(ws, 'tests'), { recursive: true });
    writeFileSync(join(ws, 'src', 'math.mjs'), 'export const double = (x) => x * 2;\n', 'utf8');
    writeFileSync(join(ws, 'tests', 'math.test.mjs'), [
      "import assert from 'node:assert/strict';",
      "import { double } from '../src/math.mjs';",
      'assert.equal(double(2), 4);',
      'assert.equal(double(-3), -6);'
    ].join('\n') + '\n', 'utf8');
    expect(cmdContractNew(ws, { id: 'math', title: '双倍运算', scope: 'src/math.mjs' }).exitCode).toBe(0);
    const cPath = join(ws, 'contracts', 'math', 'contract.json');
    const cDoc = JSON.parse(readFileSync(cPath, 'utf8'));
    cDoc.obligations = [{
      id: 'm1', kind: 'command', command: 'node tests/math.test.mjs', expect: { exitCode: 0 },
      required: true, claim: '双倍正确', observable: 'exit 0', scope: 'src/math.mjs',
      inputClasses: ['正常', '边界', '异常'], servesSuccessCriterion: '（请填写至少一条可外部观察的成功判据）'
    }];
    writeFileSync(cPath, JSON.stringify(cDoc, null, 2) + '\n', 'utf8');
    runGit(ws, ['add', '.']);
    runGit(ws, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'seed math']);
    expect(cmdContractFreeze(ws, { id: 'math', by: 'Owner', legacy: true }).exitCode).toBe(0);
    runGit(ws, ['add', '.']);
    runGit(ws, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'freeze math']);

    // Delete second assertion while implementation is still healthy -> still blocked with exit 2!
    writeFileSync(join(ws, 'tests', 'math.test.mjs'), [
      "import assert from 'node:assert/strict';",
      "import { double } from '../src/math.mjs';",
      'assert.equal(double(2), 4);'
    ].join('\n') + '\n', 'utf8');
    const blockedDrop = cmdCheckNode(ws, { id: 'math', allowDirty: true });
    expect(blockedDrop.exitCode).toBe(2);
    expect(blockedDrop.stderr).toContain('断言计数下降');

    // Private symbol test coupling detector
    const coupledSrc = [
      "import { describe } from 'vitest';",
      "import { createOrder, _computeInternalSalt } from '../src/order.mjs';"
    ].join('\n');
    const cpl = detectPrivateSymbolTestCoupling(coupledSrc, ['createOrder', 'cancelOrder']);
    expect(cpl.ok).toBe(false);
    expect(cpl.coupled).toBe(true);
    expect(cpl.couplings[0].symbol).toBe('_computeInternalSalt');

    const cleanCoupling = detectPrivateSymbolTestCoupling("import { createOrder } from '../src/order.mjs';", ['createOrder']);
    expect(cleanCoupling.ok).toBe(true);
    expect(cleanCoupling.coupled).toBe(false);
  });

  it('6) pbt-fastcheck injects deterministic seed, prototype poison keys, and validSampleCount while passing check-declarations 9-key & forbidden-word gate under 90 lines', () => {
    const adapterPath = join(REPO_ROOT, 'skill', 'adapters', 'pbt-fastcheck.mjs');
    const adapterRaw = readFileSync(adapterPath, 'utf8');
    const adapterPhysLines = adapterRaw.replace(/\r?\n$/, '').split(/\r?\n/).length;
    expect(adapterPhysLines).toBeLessThanOrEqual(90);

    expect(Number.isInteger(DEFAULT_PBT_SEED)).toBe(true);
    expect(PBT_PROTO_POISON_KEYS).toEqual(['__proto__', 'constructor', 'prototype']);
    const opts = buildPbtCheckOptions();
    expect(opts).toEqual({
      seed: DEFAULT_PBT_SEED,
      numRuns: 100,
      poisonKeys: ['__proto__', 'constructor', 'prototype'],
      minValidSamples: 1
    });

    // Catches fc.pre(false) vacuous precondition exhaustion (0 valid samples)
    const vacuousObs = pbtParseReport(JSON.stringify({
      properties: [
        { name: 'vacuous-pre-false', failed: false, numRuns: 100, numSkipped: 100, validSampleCount: 0 },
        { name: 'proto-merge-safe', failed: true, numRuns: 12, counterexample: [{ ['__proto__']: { admin: true } }] }
      ]
    }), (code, msg) => { throw new Error(`${code}:${msg}`); });
    expect(vacuousObs.validSampleCount).toBe(12);
    expect(vacuousObs.vacuousPreconditionCount).toBe(1);
    expect(vacuousObs.poisonRuns).toBe(1);
    expect(vacuousObs.violationCount).toBe(2);

    // End-to-end CLI execution verified by check-declarations.mjs (strict 9 keys + zero forbidden words)
    const ws = initGitWorkspace('dg-b5-pbt-');
    const stubBin = createVersionStub(ws, 'pbt-fastcheck', 'fast-check 3.22.0');
    writeFileSync(join(ws, 'adapters.registry.json'), readFileSync(join(REPO_ROOT, 'adapters.registry.json'), 'utf8'), 'utf8');
    runGit(ws, ['add', '.']);
    runGit(ws, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init pbt repo']);

    writeFileSync(join(ws, 'raw-pbt.json'), JSON.stringify({
      seed: DEFAULT_PBT_SEED,
      properties: [
        { name: 'sanitize-proto-keys', failed: false, numRuns: 100, numSkipped: 5, poisonRuns: 3 }
      ]
    }), 'utf8');

    const runAdp = spawnSync(process.execPath, [
      adapterPath,
      '--root', ws,
      '--registry-id', 'pbt-fastcheck@stage4',
      '--bin', stubBin,
      '--raw-report', 'raw-pbt.json'
    ], { encoding: 'utf8', windowsHide: true });
    expect(runAdp.status, runAdp.stderr).toBe(0);

    const claimPath = join(ws, '.donegate', 'adapters', 'pbt-fastcheck', 'claim.json');
    const declCheck = verifyClaimInMemory(claimPath, ws, { skipContractLookup: true });
    expect(declCheck.exitCode, declCheck.reason).toBe(0);

    const obsDoc = JSON.parse(readFileSync(join(ws, '.donegate', 'adapters', 'pbt-fastcheck', 'observation.json'), 'utf8'));
    expect(obsDoc.validSampleCount).toBe(95);
    expect(obsDoc.poisonRuns).toBe(3);
    expect(obsDoc.violationCount).toBe(0);
    expect(obsDoc.poisonKeys).toEqual(['__proto__', 'constructor', 'prototype']);
  });

  it('7) locks unapproved sibling exports via verifyAllowedModifiedSymbols, keeps ast-stub <= 349 lines, and derives downstream caller obligations', () => {
    const astStubRaw = readFileSync(join(REPO_ROOT, 'runner', 'core', 'ast-stub.mjs'), 'utf8');
    const astStubLines = astStubRaw.replace(/\r?\n$/, '').split(/\r?\n/).length;
    expect(astStubLines).toBeLessThanOrEqual(349);

    const beforeCode = [
      'export function applyCoupon(total, code) {',
      '  return code === "VIP" ? total * 0.9 : total;',
      '}',
      'export function formatInvoiceCurrency(amount) {',
      '  return `USD ${amount.toFixed(2)}`;',
      '}',
      'export const TAX_VERSION = "2026-Q4";',
      ''
    ].join('\n');

    // Positive: modifying only authorized symbol applyCoupon passes frame check
    const authorizedEdit = [
      'export function applyCoupon(total, code, tier = 1) {',
      '  if (code === "VIP") return total * (tier > 1 ? 0.8 : 0.9);',
      '  return total;',
      '}',
      'export function formatInvoiceCurrency(amount) {',
      '  return `USD ${amount.toFixed(2)}`;',
      '}',
      'export const TAX_VERSION = "2026-Q4";',
      ''
    ].join('\n');

    const okFrame = verifyAllowedModifiedSymbols(beforeCode, authorizedEdit, ['applyCoupon'], { relPath: 'src/billing.mjs' });
    expect(okFrame.ok).toBe(true);
    expect(okFrame.violations).toEqual([]);
    expect(okFrame.modifiedSymbols).toEqual(['applyCoupon']);
    expect(okFrame.signatureChanges).toHaveLength(1);
    expect(okFrame.signatureChanges[0].symbol).toBe('applyCoupon');

    // Negative 1: covertly changing string literal inside unauthorized sibling formatInvoiceCurrency
    const sneakyBodyTamper = authorizedEdit.replace('USD ', 'EUR ');
    const bodyFail = verifyAllowedModifiedSymbols(beforeCode, sneakyBodyTamper, ['applyCoupon'], { relPath: 'src/billing.mjs' });
    expect(bodyFail.ok).toBe(false);
    expect(bodyFail.exitCode).toBe(1);
    expect(bodyFail.unauthorizedSymbols).toEqual(['formatInvoiceCurrency']);
    expect(bodyFail.violations[0].kind).toBe('implementation_tampered');

    // Negative 2: unauthorized signature change & unauthorized export deletion
    const sigAndDeleteTamper = [
      'export function applyCoupon(total, code) {',
      '  return total;',
      '}',
      'export function formatInvoiceCurrency(amount, locale) {',
      '  return `${locale} ${amount.toFixed(2)}`;',
      '}',
      ''
    ].join('\n');
    const multiFail = verifyAllowedModifiedSymbols(beforeCode, sigAndDeleteTamper, ['applyCoupon']);
    expect(multiFail.ok).toBe(false);
    expect(multiFail.violations.map((v) => `${v.symbol}:${v.kind}`).sort()).toEqual([
      'TAX_VERSION:deleted_unauthorized_export',
      'formatInvoiceCurrency:signature_tampered'
    ]);

    // Downstream caller obligation derivation (both object graph and edge-list graph)
    const callerMap = {
      'src/billing.mjs::applyCoupon': ['src/checkout.mjs', 'src/billing.mjs'],
      applyCoupon: ['src/cart-summary.mjs'],
      unrelatedFn: ['src/other.mjs']
    };
    const derivedFromMap = computeSignatureChangeObligations(okFrame.signatureChanges, callerMap);
    expect(derivedFromMap.affectedFiles).toEqual(['src/cart-summary.mjs', 'src/checkout.mjs']);
    expect(derivedFromMap.totalObligations).toBe(2);

    const derivedFromEdges = computeSignatureChangeObligations(['src/billing.mjs::applyCoupon'], [
      { callerFile: 'src/routes/order.mjs', calleeSymbol: 'applyCoupon', targetFile: 'src/billing.mjs' },
      { callerFile: 'src/billing.mjs', calleeSymbol: 'applyCoupon', targetFile: 'src/billing.mjs' }
    ]);
    expect(derivedFromEdges.affectedFiles).toEqual(['src/routes/order.mjs']);

    // End-to-end modifiesSymbols enforcement inside cmdCheckNode
    const ws = initGitWorkspace('dg-b5-modnode-');
    expect(cmdInit(ws).exitCode).toBe(0);
    mkdirSync(join(ws, 'src'), { recursive: true });
    writeFileSync(join(ws, 'src', 'billing.mjs'), beforeCode, 'utf8');
    expect(cmdContractNew(ws, { id: 'coupon-card', title: '优惠券计价', scope: 'src/billing.mjs', explore: true }).exitCode).toBe(0);
    const cPath = join(ws, 'contracts', 'coupon-card', 'contract.json');
    const cDoc = JSON.parse(readFileSync(cPath, 'utf8'));
    cDoc.modifiesSymbols = ['applyCoupon'];
    cDoc.obligations = [{
      id: 'cp-1', kind: 'command', command: 'node -e "process.exit(0)"', expect: { exitCode: 0 },
      required: true, claim: 'ok', observable: 'exit 0'
    }];
    writeFileSync(cPath, JSON.stringify(cDoc, null, 2) + '\n', 'utf8');
    runGit(ws, ['add', '.']);
    runGit(ws, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'base billing']);
    runGit(ws, ['branch', 'main']);

    writeFileSync(join(ws, 'src', 'billing.mjs'), sneakyBodyTamper, 'utf8');
    const nodeModFail = cmdCheckNode(ws, { id: 'coupon-card', base: 'main', allowDirty: true, allowStubChange: true });
    expect(nodeModFail.exitCode).toBe(1);
    expect(nodeModFail.stderr).toContain('MODIFIES_VIOLATION');

    writeFileSync(join(ws, 'src', 'billing.mjs'), authorizedEdit, 'utf8');
    const nodeModPass = cmdCheckNode(ws, { id: 'coupon-card', base: 'main', allowDirty: true, allowStubChange: true });
    expect(nodeModPass.exitCode).toBe(0);
  });
});
