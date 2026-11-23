import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildProjectAtlas } from '../runner/atlas/assemble-atlas.mjs';
import { renderAtlasWorkbenchHtml } from '../runner/atlas/render-html.mjs';
import { listAtomicBrickCatalog, loadCandidateWorkflowMacros } from '../runner/dsh/workflow-jit.mjs';
import { renderPrototypeHtml } from '../runner/dsh/ui-board-engine.mjs';
import { executeDeterministicWorkflowRun } from '../runner/dsh/workflow-runner.mjs';
import { AUTOPILOT_STATES } from '../runner/dsh/autopilot-state.mjs';
import { scanTerminologyViolations } from '../skill/check-terminology.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function makeTempGitDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  writeFileSync(join(dir, '.gitignore'), '.donegate/\nworkflows/.deps/\n', 'utf8');
  writeFileSync(join(dir, 'index.mjs'), 'export const ok = 1;\n', 'utf8');
  spawnSync('git', ['-C', dir, 'init', '-q', '-b', 'main']);
  spawnSync('git', ['-C', dir, 'config', 'user.email', 'test@donegate.local']);
  spawnSync('git', ['-C', dir, 'config', 'user.name', 'DoneGate Test']);
  spawnSync('git', ['-C', dir, 'add', 'index.mjs', '.gitignore']);
  spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);
  return dir;
}

describe('DoneGate 第二轮测试问题单（#1–#6, #8–#10, #12）回归验证', () => {
  const atlas = buildProjectAtlas(REPO_ROOT);
  const html = renderAtlasWorkbenchHtml(atlas);

  it('问题 #1 & #5：所有预置与注册节点去除开头重复工具名、符合短用途标题预算，且端口/插槽零生硬黑话', () => {
    const toolPrefixRe = /^(?:Biome|Gradle|Maestro|Playwright|Gitleaks|OpenSpec|k6|Vale|Lychee|Git-Cliff|Flagger|Srclight|Beads|SQLFluff|Flyway|Atlas|Spectral|Pyright|Ruff|Schemathesis|Hurl|Storybook|Lighthouse|Typos|DepCruise|CodeGraph|Stryker|Actionlint|Syft|OSV|Trivy|Semgrep|Diffuse)\b/i;
    const jargonRe = /0-3|P95|P99|\bAST\b|SARIF|SBOM|CycloneDX|SAST|\bDOM\b|Console|stdout|JSONL|promisor|\bLCP\b|\bCLS\b|\bDDL\b|Schema|Fuzz|\bCVE\b|P0-P3|SHA-256|Breaking Changes|[0123]\s*号口|2\/3\s*号口/i;

    const bricks = [...listAtomicBrickCatalog(REPO_ROOT).values()];
    const regTpls = atlas.workbench.registeredTemplates;
    const wfNodes = readdirSync(join(REPO_ROOT, 'workflows'))
      .filter((f) => f.endsWith('.workflow.json'))
      .flatMap((f) => JSON.parse(readFileSync(join(REPO_ROOT, 'workflows', f), 'utf8')).nodes);

    for (const item of [...bricks, ...regTpls, ...wfNodes]) {
      expect(toolPrefixRe.test(item.title), `重复工具名前缀: ${item.title}`).toBe(false);
      expect(item.title.length).toBeGreaterThanOrEqual(4);
      expect(item.title.length).toBeLessThanOrEqual(12);
      for (const p of [...(item.inputs || []), ...(item.outputs || [])]) {
        expect(jargonRe.test(p.name), `端口含黑话: ${item.title} -> ${p.name}`).toBe(false);
      }
      for (const s of (item.slots || [])) {
        expect(jargonRe.test(s.label), `插槽含黑话: ${item.title} -> ${s.label}`).toBe(false);
      }
    }
  });

  it('问题 #2, #8, #9, #10：工作流派生简化为三档白话场景、清理右侧栏误导文案、硬化工作流术语门禁并移除UI看板常驻绿点', () => {
    expect(html).toContain('data-jit-preset="auto"');
    expect(html).toContain('data-jit-preset="fullstack"');
    expect(html).toContain('data-jit-preset="release"');
    expect(html).toContain('<details class="dg-jit-adv"');

    expect(html.includes('右侧栏')).toBe(false);
    expect(html.includes('右栏')).toBe(false);
    expect(html).toContain('点上方「❝ 引用」或按住 Alt+单击发到对话栏，让子代理接入组件');

    const uiboardBtnMatch = html.match(/<button[^>]*data-rail-tab="uiboard"[\s\S]*?<\/button>/);
    expect(uiboardBtnMatch).not.toBeNull();
    expect(uiboardBtnMatch[0]).not.toContain('#16a34a');

    const { macros } = loadCandidateWorkflowMacros(REPO_ROOT);
    expect(macros.get('pack-web')?.name).toBe('网页全栈工作流');
    expect(macros.get('pack-core-logic')?.name).toBe('核心纯逻辑工作流');
    expect(macros.get('pack-release')?.name).toBe('上线安全工作流');
    expect(macros.get('pack-api-guard')?.name).toBe('接口与密钥工作流');
    expect(macros.get('pack-android')?.name).toBe('安卓应用工作流');
    expect(html).toContain('另存当前为新工作流');

    const repoTermRes = scanTerminologyViolations(REPO_ROOT);
    expect(repoTermRes.exitCode).toBe(0);

    const tmp = mkdtempSync(join(tmpdir(), 'dg-r2-term-'));
    try {
      mkdirSync(join(tmp, 'runner'), { recursive: true });
      const bannedWords = ['开发', '护栏', '守护', '联防', '新开发', '工作流', '预设'].map((w) => w + '包');
      writeFileSync(join(tmp, 'runner/bad.mjs'), `export const a = ${JSON.stringify(bannedWords)};\n`, 'utf8');
      writeFileSync(join(tmp, 'runner/good.mjs'), 'export const b = ["APK 安装包", "发行包", "源码包", "复核包", "交接包", "压缩包", "工作流包含"];\n', 'utf8');
      const checkRes = scanTerminologyViolations(tmp);
      expect(checkRes.exitCode).toBe(1);
      expect(checkRes.violations.every((v) => v.file === 'runner/bad.mjs')).toBe(true);
      expect(checkRes.violations[0].matches.length).toBe(7);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('问题 #3：host-dom-root 连通下游模块组、消除 skill/runner 循环互指，且顶栏「模块 (14) 展开」带防拖拽穿透锁', () => {
    const hostNodes = atlas.workbench.hostSandbox.nodes;
    const byId = new Map(hostNodes.map((n) => [n.id, n]));
    const rootNode = byId.get('host-dom-root');
    const runnerNode = byId.get('host-dom-runner');
    const skillNode = byId.get('host-dom-skill');
    const toolsNode = byId.get('host-dom-tools');

    expect(rootNode.nextIds.length).toBeGreaterThan(0);
    expect(rootNode.nextIds).toContain('host-dom-runner');
    expect(runnerNode.nextIds).toContain('host-dom-skill');
    expect(skillNode.nextIds).not.toContain('host-dom-runner');
    expect(skillNode.nextIds).toContain('host-dom-tools');
    expect(rootNode.x).toBeLessThan(runnerNode.x);
    expect(runnerNode.x).toBeLessThan(skillNode.x);
    expect(skillNode.x).toBeLessThan(toolsNode.x);

    expect(html).toContain('data-action="toggle-sb-expand" data-node="${esc(node.id)}" data-stop-drag="1"');
    expect(html).toContain('nd.expanded = !nd.expanded; if (nd.expanded) nd.h = null;');
  });

  it('问题 #4 & #6：07 发布流补齐 rel-perf-router 降级挂起与 rel-docs-audit 死链错词裁决回修真实闭环', async () => {
    const pack07 = JSON.parse(readFileSync(join(REPO_ROOT, 'workflows/07-perf-docs-and-canary-release.workflow.json'), 'utf8'));
    const nodeIds = new Set(pack07.nodes.map((n) => n.id));
    expect(nodeIds.has('rel-docs-router')).toBe(true);

    for (const nd of pack07.nodes) {
      if (nd.id === 'rel-canary-snapshot') continue;
      for (const out of nd.outputs) {
        const wired = pack07.links.some((l) => l.fromNode === nd.id && l.fromSlot === out.id);
        expect(wired, `07 节点 ${nd.id}.${out.id} 不得悬空`).toBe(true);
      }
    }

    const tmp = makeTempGitDir('dg-r2-wf07-');
    try {
      const envFaultPack = JSON.parse(JSON.stringify(pack07));
      envFaultPack.nodes.find((n) => n.id === 'rel-k6-probe').exec = { nodeArgs: ['-e', 'process.exit(3)'] };
      const rEnv = await executeDeterministicWorkflowRun(REPO_ROOT, {
        ticketId: 'r2-wf07-env',
        worktreePath: tmp
      }, envFaultPack, { enforceDeps: false, useFingerprintCache: false, maxConsecEnvFaults: 3 });
      expect(rEnv.suspended).toBe(true);
      expect(rEnv.state).toBe(AUTOPILOT_STATES.SUSPENDED_HUMAN_GATE);
      expect(rEnv.pendingHumanGate?.nodeId).toBe('rel-human-gate');

      const docFailPack = JSON.parse(JSON.stringify(pack07));
      docFailPack.nodes.find((n) => n.id === 'rel-k6-probe').exec = { nodeArgs: ['-e', 'process.exit(0)'] };
      docFailPack.nodes.find((n) => n.id === 'rel-docs-audit').exec = { nodeArgs: ['-e', 'console.error("检出 2 处死链"); process.exit(1)'] };
      const rDoc = await executeDeterministicWorkflowRun(REPO_ROOT, {
        ticketId: 'r2-wf07-doc',
        worktreePath: tmp
      }, docFailPack, { enforceDeps: false, useFingerprintCache: false });
      expect(rDoc.ok).toBe(false);
      expect(rDoc.code).toBe('MAX_LOOPS_EXCEEDED');
      rmSync(join(REPO_ROOT, '.donegate', 'runs', 'r2-wf07-env'), { recursive: true, force: true });
      rmSync(join(REPO_ROOT, '.donegate', 'runs', 'r2-wf07-doc'), { recursive: true, force: true });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('问题 #12：美学方案 A / B / C 产出真实异构的 DOM 骨架、导航形态、字体阶梯与卡片数量分布', () => {
    const tmp = makeTempGitDir('dg-r2-uib-');
    try {
      const countCards = (s) => (s.match(/class="[^"]*\bui-surface-card\b/g) || []).length;
      const protoA = renderPrototypeHtml(tmp, { proposalId: 'swiss-minimal' });
      const protoB = renderPrototypeHtml(tmp, { proposalId: 'bento-craft' });
      const protoC = renderPrototypeHtml(tmp, { proposalId: 'industrial-dark' });

      expect(protoA.archetype).toBe('editorial-asymmetric');
      expect(protoB.archetype).toBe('tactile-bento');
      expect(protoC.archetype).toBe('cockpit-split');

      expect(protoA.html).toContain('class="ed-masthead"');
      expect(protoA.html).toContain('Georgia');
      expect(countCards(protoA.html)).toBe(3);

      expect(protoB.html).toContain('class="bt-pill-island"');
      expect(protoB.html).toContain('bt-grid');
      expect(countCards(protoB.html)).toBe(6);

      expect(protoC.html).toContain('class="ck-icon-rail"');
      expect(protoC.html).toContain('class="ck-telemetry-bar"');
      expect(protoC.html).toContain('<polyline');
      expect(countCards(protoC.html)).toBe(8);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
