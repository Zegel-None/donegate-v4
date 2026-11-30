// 公开分发包构建与同构干跑校验器（build-public.mjs）：
//   node skill/build-public.mjs [--out <目录>] [--verify-runtime]   构建脱敏公开包并执行同构与可选运行态门禁
//   node skill/build-public.mjs --dry-check [--verify-runtime]      内存临时目录干跑完整构建 + 公开包同构/运行态门禁（不触碰 ../DoneGate）
// 退出码：0 打包/干跑全绿；1 缺文件、包内死链、模块断链、漏装单测、含未守卫私有目录断言或运行态自检失败；3 读不出 VERSION
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkByExt } from './fs-walk.mjs';
import { auditModuleIntegrity } from './check-module-integrity.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bpIsRegularFile = (p) => {
  try { return statSync(p).isFile(); } catch { return false; }
};

export const PUBLIC_PAYLOAD = [
  ['.gitattributes', '跨平台换行规范：源码与钩子保持 LF，Windows 原生批处理脚本强制 CRLF'],
  ['.gitignore', '忽略运行期产物 (.donegate / .dsh / workflows/.deps / node_modules)'],
  ['_typos.toml', '拼写检查配置：排除红测夹具与领域技术缩写误报'],
  ['.github/workflows/donegate-ci.yml', 'GitHub Actions：Linux + Windows 双平台自动门禁与单元测试流水线'],
  ['donegate', '写方技能：路由器 + 15 张精简实操卡'],
  ['donegate-judge', '判方技能：只能 /donegate-judge 调起，只答 pass/fail/unknown'],
  ['donegate-forge', '扩展工坊：普适六形态提取 → 薄适配器与画布卡片 → 三组必红夹具 → 登记与 3 批淘汰'],
  ['bricks', '外部工具能力与画布卡片端口清单（供工作台与依赖巡检读取）'],
  ['workflows', '轻量预置工作流目录（外部开源依赖按需一键补齐至 workflows/.deps/<id>/）'],
  ['install-dsh-web.cmd', 'Windows 一键检测环境、挂载 DeepSeek Harness Web 插件包并执行六道门禁真机验真脚本（CRLF + UTF-8）'],
  ['runner/README.md', '判定核说明'],
  ['runner/donegate.mjs', '判定核 CLI：三级按需变焦驾驶舱、密封切片与全命令总入口'],
  ['runner/engine.mjs', '判定核引擎：影响面传播与分类器'],
  ['runner/run-criterion.mjs', '判据执行器：三件套哈希链与脏树校验'],
  ['runner/run-stage.mjs', '阶段执行入口'],
  ['runner/self-test.mjs', '判定核红测自检夹具'],
  ['runner/shared', 'L0 共享基础原语：工作台持久化状态读取、子代理环境清洗与浏览器安全拉起器'],
  ['runner/core', '判定核内部实现：防篡改账本、六道门、隔离探测、三色图、影响雷达与密封契约切片'],
  ['runner/cockpit', 'L5 主控三级按需变焦驾驶舱：locate/zoom/impact/brief 渲染器、骨架压缩与零依赖 stdio MCP 服务'],
  ['runner/harnesses', 'L5 可插拔 AI Harness 宿主适配层（统一 protocol + DSH / Antigravity / Claude Code / Codex 四宿主原生适配）'],
  ['runner/atlas', '完结门无限画布工作台：项目看板、确定性工作流、一键补齐依赖与 DSH 引用胶囊联动'],
  ['runner/atlas-fixtures.mjs', '工作台全栈测绘与实时刷新自检夹具'],
  ['runner/donegate-fixtures.mjs', '十二条核心命令、密封胶囊 V2 与单卡微门禁端到端自检夹具'],
  ['runner/dsh', 'DeepSeek Harness Web 原生插件包装配、工作流依赖隔离补齐与确定性工作流引擎'],
  ['runner/dsh-fixtures.mjs', 'DSH Web 创造模式插件包、Windows 路径与客户端插槽 VM 自检夹具'],
  ['skill/adapters', '适配器层：34 个外部确定性工具适配器（Adapter Protocol v1.1）'],
  ['adapters.registry.json', '适配器注册表（冻结 stage / checkedBy / 盲区）'],
  ['ledger.json', '工具入网台账（3 批硬淘汰制）'],
  ['batches.jsonl', '工具批次记录'],
  ['escapes.jsonl', '漏网之鱼台账（全绿后仍踩出的 bug 与对应独立门禁）'],
  ['thresholds.json', '四维提交预算、认知复杂度与契约规模默认阈值配置'],
  ['.dependency-cruiser.cjs', '十条单向无环分层与公共门面边界守卫配置'],
  ['package.json', '可选开发依赖（vitest + stryker）；判定核本身零依赖'],
  ['vitest.config.mjs', 'Vitest 配置（兼容 npm test 与 npx vitest run）'],
  ['stryker.config.mjs', 'Stryker 变异测试配置'],
  ['tests/adapters', '34 套外部适配器离线必红夹具与 run-stage 反例自测套件'],
  ['tests/hash.test.mjs', '哈希与归一化指纹测试'],
  ['tests/donegate-core.test.mjs', '核心命令、三色边与防伪哈希链测试'],
  ['tests/donegate-workflow.test.mjs', '复核包、进度卡、工作台与 Windows 钩子测试'],
  ['tests/preset-workflows.test.mjs', '预置十阶段工作流、懒加载依赖门禁与新增适配器测试'],
  ['tests/hermetic-slice.test.mjs', '三级渐进路由、AST 接口存根剥离、密封胶囊与单卡微门禁测试'],
  ['tests/round2-workbench.test.mjs', '第二轮与第三轮工作台卡片粒度、目录去重与检查记录单测'],
  ['tests/win11-shared-pool.test.mjs', 'Windows 11 共享依赖底座池对账与回退自愈单测'],
  ['tests/deps-canvas-refresh.test.mjs', '工作流依赖同步与 UI 增强套件刷新单测'],
  ['tests/round3-toolbar-overview.test.mjs', '第三轮顶栏精简、挂机运行态、白话全景体检与分流刷新单测'],
  ['tests/visio-snap.test.mjs', 'Visual Studio / Visio 智能对齐标尺、端口拉直与等间距参考线单测'],
  ['tests/round3-dsh-subagent-isolation.test.mjs', '第三轮子代理会话界面隔离与移除冗余 UI 看板路由防回潮单测'],
  ['tests/dsh-subagent-isolation.test.mjs', '第四轮 DSH 子智能体人机直聊双层隔离守卫单测'],
  ['tests/shared-pool-npm-cells.test.mjs', '第四轮共享池 npm-cells 独立工具舱与确定性入池单测'],
  ['tests/round4-workbench-smoke.test.mjs', '第四轮零魔法数字 Louvain 模块度聚合与无头浏览器全交互冒烟单测'],
  ['tests/verify-install.test.mjs', '裸机 Windows 排雷与防撒谎六道安装验真回执单测'],
  ['tests/stage1-lint-edit-aci.test.mjs', '单文件毫秒级微门禁与派生台账去连坐单测'],
  ['tests/stage2-companion-scope-shard.test.mjs', '显式文件伴生子模块自动认领与 Louvain 胶囊分片建议单测'],
  ['tests/stage3-impact-public-parity.test.mjs', '跨文件锚点影响面雷达与公开包同构干跑门禁单测'],
  ['tests/stage4-preflight-protocol.test.mjs', '子代理工作树失联 1 秒熔断守卫与派工协议对齐单测'],
  ['tests/stage5-doc-budgets-remediation.test.mjs', '文档词数预算、Slop Checklist 与 lint-edit 修复配方单测'],
  ['tests/stage6-heldout-confession.test.mjs', 'Base-Branch Held-Out 判据防篡改、ConfessionReport 自首单与 --compact 输出单测'],
  ['tests/stage7-control-plane-routing.test.mjs', '本地控制面会话令牌/Host鉴权、环境变量清洗与自适应执行路由/2轮自愈熔断单测'],
  ['tests/stage8-os-sandbox-gc.test.mjs', '可选 OS 级沙箱策略/软降级、Worktree Held-Out 只读镜像、可逆操作分级与 Autopilot GC 巡检单测'],
  ['tests/stage9-ach-jittest-judge.test.mjs', 'ACH 语义变异、JiT 捕获测试 RubFake 过滤与门 5 多模型共识投票/半形式化推理单测'],
  ['tests/stage10-ui-live-eval.test.mjs', '前端多模态活体评估器：四维美学 Rubric、无头浏览器报错/死按钮探针与回环防护单测'],
  ['tests/stage11-governance-compiler.test.mjs', '声明式默认治理流编译器、Base+Overlay 继承、AI 提案确认与防伪底线关闭红字披露单测'],
  ['tests/stage12-governance-ui-routes.test.mjs', '治理工作流同源 HTTP 接口、提案对比确认闭环与工作台极简开关/高级视图单测'],
  ['tests/stage13-trust-ladder-templates.test.mjs', '零选档模型信任阶梯克制减负、安全带回系提醒与个人常用模板跨项目复用单测'],
  ['tests/stage14-ssot-disclosure-hooks.test.mjs', '防伪底线关闭红字全端披露（进度卡/交接包/早间简报）、钩子 SSOT 联动与挂机信任回写单测'],
  ['tests/stage12-dsh-auth-and-install.test.mjs', 'DSH 插件多工作区共享 Token、Puck 嵌套鉴权、安全 workspace bundle 安装与治理面板 SSE 接线单测'],
  ['tests/stage13-python-first-class.test.mjs', 'Python 一等公民：杜绝 0 文件假 PASS、ast-stub 类型注解与 __init__.py、Python 导入红线、默认治理流自动激活与 init 探测单测'],
  ['tests/stage14-explore-track-promote.test.mjs', 'OpenSpec 双轨探索态（track=explore）、TTL 过期检测、交付隔离与 contract promote 晋升冻结闭环单测'],
  ['tests/stage15-exclusive-resource-scheduling.test.mjs', 'Bazel/CTest/OpenHTF 契约执行画像、envPassthrough、preFlightPlug 与混合 Worktree/宿主机串行挂机调度单测'],
  ['tests/stage16-self-debug-hardening.test.mjs', '全仓自检 36 项缺陷加固对抗回归套件（控制面安全/复杂度门禁/探索双轨与判定核/Python 与适配器/治理引擎）'],
  ['tests/stage17-architecture-elegance.test.mjs', '六层严格单向无环金字塔、零孤儿 100% 覆盖、门面封装与变焦驾驶舱分层节奏回归单测'],
  ['tests/decisions-five-sections.test.mjs', '运行期 ADR 决策记录 INV-13 只增不改与 §2.5 五段结构门禁单测'],
  ['tests/cockpit-zoom-blindfold.test.mjs', '主控零魔法数字三级按需变焦驾驶舱 (brief / zoom) 与 1-Hop 单测推导测试'],
  ['tests/stage19-cbm-rank.test.mjs', 'CBM 文件级加权图与个性化 PageRank 排序内核单测'],
  ['tests/stage20-cockpit-locate.test.mjs', '任务描述直达定位命令 (donegate locate) 单测'],
  ['tests/stage21-cockpit-skeleton.test.mjs', 'Agentless 式文件骨架视图 (zoom --skeleton) 单测'],
  ['tests/stage22-cockpit-mcp.test.mjs', '驾驶舱零依赖 stdio MCP 服务 (donegate mcp) 子进程单测'],
  ['tests/stage23-standalone-cockpit-adapter.test.mjs', '独立通用变焦驾驶舱、宿主治理适配层隔离与外部多语言仓库端到端单测'],
  ['tests/stage24-cli-flow-discover-mcp.test.mjs', 'CLI 治理流快捷入口、存量仓库 init --discover 逆向建图与 MCP 治理护栏工具单测'],
  ['tests/stage25-harness-adapters-antigravity.test.mjs', '可插拔 AI Harness 宿主适配层、多工作区 MCP 治理模式与 Antigravity 原生插件/随身质检钩子单测'],
  ['tests/stage26-industrial-verification-hardening.test.mjs', '工业级四刀验证加固：冻结测试基线重放、PreToolUse 防绕过/防代签、回合增量快照 3 次熔断与观察期采纳率单测'],
  ['tests/stage27-judge-sanitizer-meta-filter.test.mjs', '门 5 剥离摘要/CoT 审校隔离、判 fail 强制反例追踪、包外伴生元数据与非对称负评二审消噪单测'],
  ['tests/stage28-nonce-egress-sandbox-probe.test.mjs', '外源文本随机 Nonce 防注入信封、跨平台出口白名单代理、主动断网探针与挂机真沙箱接线单测'],
  ['tests/stage29-claude-codex-harnesses-spiller.test.mjs', 'Claude Code 与 OpenAI Codex 原生宿主适配器、HookOutputSpiller 防爆窗与 STOP/STEER 急停纠偏单测'],
  ['tests/stage31-self-host-onboarding.test.mjs', '八批次自举工具链零摸索收口：patch-edit --spec 多文件原子批改、zoom rules 跨文件同步清单与胶囊指引单测'],
  ['tests/canvas-batch1-product-flow.test.mjs', 'Canvas-Batch 1：三级产品价值流硬封顶校验、防套娃重名、XState 唯一入口与 role=infra 底座契约分流单测'],
  ['tests/canvas-batch2-mechanical-progress.test.mjs', 'Canvas-Batch 2：五阶纯机械进度阶梯、保分母向下取整汇总、封签失效降级与四端一致性单测'],
  ['tests/canvas-batch3-reflexion-product-atlas.test.mjs', 'Canvas-Batch 3：Murphy 四态软件反射对账、三级产品流优先装配、底座托盘隔离与跨层重名根治单测'],
  ['tests/canvas-batch4-layout-viewport-cards.test.mjs', 'Canvas-Batch 4 & 5：主干拉直排版、视口记忆、幽灵锚点、底座托盘与 L4 防失忆透视抽屉单测'],
  ['tests/canvas-batch6-story-impact-viewports.test.mjs', 'Canvas-Batch 6：CodeTour 故事线走读播放器、下游变更波及图层与双视口零溢出真机单测'],
  ['tests/preset-real-tools-e2e.mjs', '云端缓存真实外部工具链与 PostgreSQL 16 端到端演练运行器'],
  ['skill/assert.mjs', '基础断言库'],
  ['skill/fs-walk.mjs', '文件遍历库'],
  ['skill/hash.mjs', 'SHA-256 与归一化指纹'],
  ['skill/io.mjs', '严格 JSON 读写'],
  ['skill/schema-lite.mjs', '零依赖 schema 校验'],
  ['skill/cognitive-complexity.mjs', '门禁原语：零依赖词法认知复杂度（Campbell 2018）与反压行钻空子分析器'],
  ['skill/commit-hygiene-metrics.mjs', '门禁原语：有效代码行度量、重定位搬移折算与预算加载器'],
  ['skill/lint-edit.mjs', '门禁：毫秒级单文件编辑即时护栏（语法、复杂度、压行、术语与内联脚本漏挂）'],
  ['skill/lint-edit', '门禁伴生模块：lint-edit 结构化修复配方'],
  ['skill/check-doc-budgets.mjs', '门禁：AGENTS.md 字节/行数预算与反废话 Slop Checklist 校验'],
  ['skill/preflight-subagent.mjs', '门禁：子代理工作树启动健康探针与 1 秒失联熔断守卫'],
  ['skill/check-brick-liveness.mjs', '门禁：工具 3 批硬淘汰制'],
  ['skill/check-brick-observations.mjs', '门禁：工具观测断言器（将适配器 observation.json 判成红/绿）'],
  ['skill/check-commit-hygiene.mjs', '门禁：四维结构化提交预算、认知复杂度、逐 diff 反作弊与反空壳拦截'],
  ['skill/check-module-integrity.mjs', '门禁：零依赖跨文件 ESM 导出绑定、大小写路径与幽灵依赖校验'],
  ['skill/install-hooks.mjs', '辅助：一键部署 .githooks/pre-commit 自动提交前硬拦截'],
  ['skill/new-adapter.mjs', '辅助：填空式薄适配器脚手架生成器（自动委托 _shared.mjs）'],
  ['skill/check-declarations.mjs', '门禁：适配器协议九字段校验'],
  ['skill/check-decisions.mjs', '门禁：运行期 ADR 决策记录只增不改（INV-13）与五段结构校验'],
  ['skill/check-escapes.mjs', '门禁：漏网之鱼识别、根因回归门禁与 GitHub Issue 反馈助手'],
  ['skill/check-forge-cards.mjs', '门禁：工坊技能能否加载、六张卡是否齐全且链接可达'],
  ['skill/check-intent.mjs', '门禁：意图与约束校验'],
  ['skill/check-judge.mjs', '门禁：判方输出校验'],
  ['skill/check-orphans.mjs', '门禁：孤儿与未覆盖检查'],
  ['skill/check-reviewpack.mjs', '门禁：复核包五类白名单'],
  ['skill/check-skills.mjs', '门禁：技能是否可被 AI 加载'],
  ['skill/check-stage.mjs', '门禁：阶段推进硬门'],
  ['skill/check-symbols.mjs', '门禁：符号与基线校验'],
  ['skill/symbols-baseline.json', '重复函数与死代码棘轮基线（供 check-symbols 与默认治理流读取）'],
  ['skill/symbols-fixtures.mjs', '重复函数与死代码门禁必红夹具'],
  ['skill/wiring-baseline.json', '外部工具 advisory 不接线理由台账基线'],
  ['skill/check-terminology.mjs', '门禁：全局界面与工程名词归一化检查（拦截开发流/宏/资产等口语漂移词）'], // dg-term-allow: 登记名词门禁职责说明
  ['skill/install-skills.mjs', '辅助：部署技能目录到 DSH'],
  ['skill/verify-install-probes.mjs', '辅助：裸机 Windows 环境探针、脚本策略与长路径排雷器'],
  ['skill/verify-install.mjs', '门禁：一站式 Agent 安装与六道防撒谎真机验真回执生成器'],
  ['skill/progress-note.mjs', '开放入口：供用户 Agent 向进度卡片追加自定义报喜或报忧'],
  ['skill/17-适配器协议.md', '适配器协议 v1.1：编写适配器的唯一接口契约（九字段 / 三值退出码 / 必红夹具）']
];

const PRIVATE_ONLY_REPO_DIRS_RE = /\bjoin\s*\(\s*REPO_ROOT\s*,\s*['"](?:tools|contracts|设计|参考|decisions|归档|证据)(?:['"]|\/)/;
const PRIVATE_ONLY_HOST_NODE_RE = /\bexpect\s*\(\s*toolsNode\s*\)\s*\.toBeDefined\s*\(/;
const PRIVATE_CODE_HEADER_LEAK_RE = /(?:设计\/|参考\/|归档\/|证据\/|docs\/plans\/|adr\/\d+|skill\/(?:0[0-9]|1[0-6])\b|\b0[0-9]\s*§|\bW1[0-9][a-z]?\b)/i;

function bpAuditCodeHeaderLeaks(outDir, fails) {
  for (const absF of walkByExt(outDir, ['.mjs', '.js'])) {
    const rel = relative(outDir, absF).split(sep).join('/');
    if (rel === 'skill/build-public.mjs') continue;
    const raw = readFileSync(absF, 'utf8');
    const hdr = [];
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (t.startsWith('#!')) continue;
      if (t.startsWith('//')) hdr.push(t);
      else if (hdr.length > 0 || t !== '') break;
    }
    const joined = hdr.join('\n');
    const hit = joined.match(PRIVATE_CODE_HEADER_LEAK_RE);
    if (hit) fails.push(`公开包源码顶部注释残留私有文档代号 (${rel})：命中 "${hit[0]}"`);
  }
}

function bpCheckTestFilePrivateAssumptions(testAbs, relPath, fails) {
  const raw = readFileSync(testAbs, 'utf8');
  if (raw.includes('@dg-public-ok')) return;
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('dg-public-ok') || /^\s*\/\//.test(line)) continue;
    const win = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 4)).join('\n');
    if (PRIVATE_ONLY_REPO_DIRS_RE.test(line) && !/\bexistsSync\s*\(/.test(win)) {
      fails.push(`公开包单测私有目录硬编码风险 (${relPath}:L${i + 1})：未加 existsSync 守卫直接访问母仓私有目录 → ${line.trim()}`);
    }
    if (PRIVATE_ONLY_HOST_NODE_RE.test(line) && !/\bexistsSync\s*\(/.test(win)) {
      fails.push(`公开包单测私有节点硬编码风险 (${relPath}:L${i + 1})：未加 existsSync(join(REPO_ROOT, 'tools')) 守卫断言 toolsNode`);
    }
  }
}

function bpAuditCiWorkflowScripts(outDir, fails) {
  const ciPath = join(outDir, '.github', 'workflows', 'donegate-ci.yml');
  if (!existsSync(ciPath)) return;
  const lines = readFileSync(ciPath, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#') || line.startsWith('if [')) continue;
    const m = line.match(/^(?:run:\s*)?node\s+["']?((?:runner|skill|tests|tools)\/[A-Za-z0-9_./-]+\.mjs)["']?/);
    if (m && !existsSync(join(outDir, m[1]))) {
      fails.push(`公开包 CI 工作流引用缺失脚本 (.github/workflows/donegate-ci.yml:L${i + 1})：${m[1]}`);
    }
  }
}

function bpHasTopPrivateOnlyDirective(raw) {
  const headLines = String(raw || '').split(/\r?\n/).slice(0, 10);
  return headLines.some((l) => /^\s*\/\/[^\n]*@dg-private-only\b/.test(l));
}

function bpExtractTestSummary(raw) {
  for (const line of String(raw || '').split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('//') && !t.includes('@dg-')) {
      const cleaned = t.replace(/^\/\/\s*/, '').trim();
      if (cleaned) return cleaned.slice(0, 96);
    }
    if (t && !t.startsWith('//') && !t.startsWith('#!')) break;
  }
  const dm = String(raw || '').match(/\bdescribe\s*\(\s*['"`]([^'"`]+)['"`]/);
  return dm ? dm[1].trim().slice(0, 96) : '';
}

export function resolvePublicPayload(rootDir = ROOT, basePayload = PUBLIC_PAYLOAD) {
  const out = [...basePayload];
  const seen = new Set(out.map(([rel]) => rel));
  const testsDir = join(rootDir, 'tests');
  if (!existsSync(testsDir)) return out;
  for (const name of readdirSync(testsDir).sort()) {
    if (!name.endsWith('.test.mjs')) continue;
    const rel = `tests/${name}`;
    if (seen.has(rel)) continue;
    const raw = readFileSync(join(testsDir, name), 'utf8');
    if (bpHasTopPrivateOnlyDirective(raw)) continue;
    out.push([rel, bpExtractTestSummary(raw) || `${name} 自动化回归单测`]);
    seen.add(rel);
  }
  return out;
}

export function auditPublicBundleParity(rootDir, outDir, payloadList = null) {
  const effList = Array.isArray(payloadList) ? payloadList : resolvePublicPayload(rootDir);
  const fails = [];
  const payloadSet = new Set(effList.map(([rel]) => rel));
  const testsDir = join(rootDir, 'tests');
  if (existsSync(testsDir)) {
    for (const name of readdirSync(testsDir)) {
      if (!name.endsWith('.test.mjs')) continue;
      const rel = `tests/${name}`;
      const raw = readFileSync(join(testsDir, name), 'utf8');
      if (bpHasTopPrivateOnlyDirective(raw)) continue;
      if (!payloadSet.has(rel) || !existsSync(join(outDir, rel))) {
        fails.push(`公开包漏装单测 (${rel})：未拷贝至输出包且未标注 // @dg-private-only`);
      }
    }
  }
  const modRes = auditModuleIntegrity(outDir);
  for (const mf of modRes.fails || []) fails.push(`公开包模块完整性断链：${mf}`);
  bpAuditCodeHeaderLeaks(outDir, fails);
  bpAuditCiWorkflowScripts(outDir, fails);
  const outTestsDir = join(outDir, 'tests');
  if (existsSync(outTestsDir)) {
    for (const name of readdirSync(outTestsDir)) {
      if (name.endsWith('.test.mjs')) bpCheckTestFilePrivateAssumptions(join(outTestsDir, name), `tests/${name}`, fails);
    }
  }
  return { ok: fails.length === 0, fails };
}

const inCode = (text, at) => {
  const ls = text.lastIndexOf('\n', at) + 1;
  return (text.slice(ls, at).match(/`/g) || []).length % 2 === 1;
};
const MARK = '（私有仓）';
const MENTION_RE = /(?<![\w/.\-])((?:设计|参考|归档|证据|decisions|contracts|bricks|workflows|runner|tests|docs|skill|tools)\/[^\s`"'\[\]，。、；：|<>]+)/g;
const NEITHER_SIDE = new Map([
  ['tests/fixtures', '规格 §15 举例用的样例目录，从未创建过（私有仓也没有）'],
  ['参考/链接', '散文「业界参考/链接/字数」，不是路径'],
  ['workflows/.deps', '运行期按需拉取的隔离依赖目录（已加入 .gitignore，不随仓库分发）']
]);
const NOTE_HEAD = /[（(](私有仓|不在公开分发包内|调研\/评审材料)/;
const linkRe = /\[([^\]]*)\]\(([^)]+)\)/g;

const bpUrlSpans = (line) => [...line.matchAll(/https?:\/\/\S+/g)].map((m) => [m.index, m.index + m[0].length]);
const bpInUrl = (spans, at) => spans.some(([a, b]) => at >= a && at < b);
const bpIsNeither = (hit) => [...NEITHER_SIDE.keys()].some((k) => hit.startsWith(k));
const bpIsNoted = (line, end) => line.slice(end, end + 60).includes(MARK) || line.slice(end, end + 60).includes('不在公开分发包内');

function bpResolveMention(outDir, pkgFiles, hit) {
  const stem = hit.replace(/\/?\*+.*$/, '');
  if (stem && existsSync(join(outDir, stem))) return true;
  for (const c of [hit, hit + '.md', hit + '.jsonl', hit + '.json']) {
    if (existsSync(join(outDir, c))) return true;
  }
  return pkgFiles.some((f) => f.startsWith(hit) || hit.startsWith(f));
}

function bpDowngradePrivateMarkdownLinks(outDir) {
  const downgraded = [];
  for (const f of walkByExt(outDir, ['.md'])) {
    const text = readFileSync(f, 'utf8');
    const next = text.replace(linkRe, (whole, label, url, offset) => {
      if (inCode(text, offset)) return whole;
      const bare = url.replace(/^<(.*)>$/, '$1');
      if (/^(https?:|#|mailto:)/.test(bare)) return whole;
      const target = resolve(dirname(f), bare.replace(/#.*$/, ''));
      if (existsSync(target)) return whole;
      downgraded.push(relative(outDir, f).split(sep).join('/') + ' → ' + url);
      return (label.trim() || '相关材料') + '（调研/评审材料，不在公开分发包内）';
    });
    if (next !== text) writeFileSync(f, next, 'utf8');
  }
  return downgraded;
}

function bpMarkSingleLineMentions(line, lineNo, relMd, outDir, pkgFiles, marked) {
  const spans = bpUrlSpans(line);
  let out = '';
  let last = 0;
  for (const m of line.matchAll(MENTION_RE)) {
    const hit = m[1], at = m.index, end = at + hit.length;
    if (bpInUrl(spans, at) || bpIsNeither(hit) || NOTE_HEAD.test(hit) || bpIsNoted(line, end) || bpResolveMention(outDir, pkgFiles, hit)) continue;
    const cut0 = line[end] === '`' ? end + 1 : end;
    const cut = line[cut0] === ' ' ? cut0 + 1 : cut0;
    out += line.slice(last, cut) + MARK;
    last = cut;
    marked.push(`${relMd}:${lineNo} → ${hit}`);
  }
  return last > 0 ? out + line.slice(last) : null;
}

function bpAnnotateMentionsInFiles(outDir, pkgFiles) {
  const marked = [];
  for (const f of walkByExt(outDir, ['.md'])) {
    const relMd = relative(outDir, f).split(sep).join('/');
    const lines = readFileSync(f, 'utf8').split('\n');
    let dirty = false;
    for (let i = 0; i < lines.length; i++) {
      const updated = bpMarkSingleLineMentions(lines[i], i + 1, relMd, outDir, pkgFiles, marked);
      if (updated !== null) { lines[i] = updated; dirty = true; }
    }
    if (dirty) writeFileSync(f, lines.join('\n'), 'utf8');
  }
  return marked;
}

function bpCollectDanglingMentions(outDir, pkgFiles) {
  const dangling = [];
  let mentions = 0;
  for (const f of walkByExt(outDir, ['.md'])) {
    const relMd = relative(outDir, f).split(sep).join('/');
    const lines = readFileSync(f, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i], spans = bpUrlSpans(line);
      for (const m of line.matchAll(MENTION_RE)) {
        const hit = m[1], at = m.index;
        if (bpInUrl(spans, at) || bpIsNeither(hit)) continue;
        mentions++;
        if (!NOTE_HEAD.test(hit) && !bpIsNoted(line, at + hit.length) && !bpResolveMention(outDir, pkgFiles, hit)) {
          dangling.push(`${relMd}:${i + 1} → ${hit}`);
        }
      }
    }
  }
  return { mentions, dangling };
}

function bpAuditDeadMarkdownLinks(outDir) {
  const dead = [];
  let links = 0;
  for (const f of walkByExt(outDir, ['.md'])) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(linkRe)) {
      const url = m[2];
      if (inCode(text, m.index)) continue;
      const bare = url.replace(/^<(.*)>$/, '$1');
      if (/^(https?:|#|mailto:)/.test(bare)) continue;
      links++;
      if (!existsSync(resolve(dirname(f), bare.replace(/#.*$/, '')))) {
        dead.push(relative(outDir, f).split(sep).join('/') + ' → ' + url);
      }
    }
  }
  return { links, dead };
}

function bpCopyPayloadItems(rootDir, outDir, payloadList = resolvePublicPayload(rootDir)) {
  const copied = [];
  for (const [rel, why] of payloadList) {
    const src = join(rootDir, rel);
    if (!existsSync(src)) return { error: '缺分发物：' + rel, copied: [] };
    const dst = join(outDir, rel);
    mkdirSync(dirname(dst), { recursive: true });
    cpSync(src, dst, { recursive: true, filter: (s) => !s.replace(/\\/g, '/').includes('/workflows/.deps') });
    const n = statSync(dst).isDirectory()
      ? readdirSync(dst, { recursive: true }).filter((x) => bpIsRegularFile(join(dst, x))).length
      : 1;
    copied.push([rel, n, why]);
  }
  return { error: null, copied };
}

function bpRenderPublicChangelog(pkgVersion) {
  return [
    '# Changelog',
    '',
    `## ${pkgVersion}`,
    '',
    '- **严格单向无环分层架构与 100% 零复杂度超标**：剥离 L0 共享原语底座（`runner/shared/`）、纯化 L1 无头判定核（`runner/core/`）、独立 L5 变焦驾驶舱（`runner/cockpit/`）并将 DSH 编排拆分为 `deps/` · `autopilot/` · `host/` 三个高内聚子域；全仓 JS/TS 源码认知复杂度 100% ≤ 25，全跨层强制走公共门面且分层铁律 0 违规。',
    '- **图谱变焦驾驶舱与零依赖 MCP 服务**：内置入度阻尼 CBM 加权图个性化 PageRank 任务定位（`donegate locate`，Recall@5 较 `grep` 高 +18.3 pp，零词汇重叠隐藏依赖 64.7% vs 5.9%）、Agentless 骨架视图（`zoom --skeleton`，平均压缩 > 84%）、全视图 `--budget` 成本自报、多跳（≤3 跳）`impact` 测试反推、调用边三级置信度标注与 `donegate mcp` 零依赖 stdio MCP 服务。',
    '- **声明式默认治理流与 34 个确定性工具适配器**：内置 `donegate flow` 五条官方默认治理流（Base+Overlay 编译、业主关闭防伪底线红字披露），接入 `oxlint` / `shellcheck` / `depcruise` / `ruff` / `ty` / `complexipy` / `import-linter` / `pytest` 等 34 个外部确定性工具适配器及头注自述防腐、布尔 `sort` 比较器拦截微门禁。',
    '- **Python 一等公民 + OpenSpec 双轨探索态 + 独占资源混合挂机调度**：支持 `contract new --explore` / `contract promote` 探索双轨，以及纯代码 Git Worktree 并行 + 桌面/硬件独占资源宿主机串行混合调度。',
    '- **36 项控制面安全加固与一站式安装验真**：本地控制面会话令牌与 Loopback Host/Origin 守卫、SSRF 代理防护、路径穿越阻断、门 5 多模型共识、Held-Out 防篡改验真、`node skill/verify-install.mjs --install` 六道防撒谎真机回执、Louvain 自适应无限画布与共享依赖池 `npm-cells/<id>/`。',
    ''
  ].join('\n');
}

function bpPrepareCleanOutDir(outDir) {
  if (!existsSync(outDir)) {
    mkdirSync(outDir, { recursive: true });
    return;
  }
  for (const name of readdirSync(outDir)) {
    if (name !== '.git') rmSync(join(outDir, name), { recursive: true, force: true });
  }
}

function bpWriteRootGeneratedFiles(rootDir, outDir, pkgVersion) {
  const outCmdPath = join(outDir, 'install-dsh-web.cmd');
  if (existsSync(outCmdPath)) writeFileSync(outCmdPath, readFileSync(outCmdPath, 'utf8').replace(/\r?\n/g, '\r\n'), 'utf8');
  writeFileSync(join(outDir, 'VERSION'), pkgVersion + '\n', 'utf8');
  writeFileSync(join(outDir, 'LICENSE'), readFileSync(join(rootDir, 'LICENSE')));
  writeFileSync(join(outDir, 'CHANGELOG.md'), bpRenderPublicChangelog(pkgVersion), 'utf8');
  writeFileSync(join(outDir, 'README.md'), readFileSync(join(rootDir, 'docs', 'public-README.md'), 'utf8').replaceAll('{{VERSION}}', pkgVersion), 'utf8');
  const enReadmePath = join(rootDir, 'docs', 'public-README.en.md');
  if (existsSync(enReadmePath)) {
    writeFileSync(join(outDir, 'README.en.md'), readFileSync(enReadmePath, 'utf8').replaceAll('{{VERSION}}', pkgVersion), 'utf8');
  }
  writeFileSync(join(outDir, 'AGENTS.md'), readFileSync(join(rootDir, 'docs', 'public-AGENTS.md'), 'utf8').replaceAll('{{VERSION}}', pkgVersion), 'utf8');
}

function bpPrintBuildSummary(rootDir, outDir, pkgVersion, copied, pkgFiles, totalKB, stats) {
  console.log(`公开分发包：${relative(rootDir, outDir) || outDir}  （版本 ${pkgVersion}）`);
  for (const [rel, n, why] of copied) console.log('  ' + rel.padEnd(38) + String(n).padStart(3) + ' 个文件   ' + why);
  console.log(`  合计 ${pkgFiles.length} 个文件 / ${totalKB} KB`);
  console.log(`降级链接 ${stats.downgradedCount} 处 | 链接审计：${stats.links} 条相对链接，死链 ${stats.deadCount} 条`);
  console.log(`路径提及审计：${stats.mentions} 处非链接提及，注明「${MARK}」${stats.markedCount} 处，未注明悬空 ${stats.danglingCount} 条`);
  console.log(`同构干跑门禁：${stats.parityOk ? 'PASS（单测全同步、ESM 零断链、CI 脚本齐全、零私有路径裸断言）' : `FAIL (${stats.parityFailCount} 处)`}`);
}

export function verifyPublicBundleRuntime(outDir) {
  const needsTempGit = !existsSync(join(outDir, '.git'));
  if (needsTempGit) {
    spawnSync('git', ['-C', outDir, 'init', '-q']);
    spawnSync('git', ['-C', outDir, 'config', 'user.email', 'verify@donegate.local']);
    spawnSync('git', ['-C', outDir, 'config', 'user.name', 'DoneGate Verify']);
    spawnSync('git', ['-C', outDir, 'add', '-A']);
    spawnSync('git', ['-C', outDir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'verify-public']);
  }
  const steps = [
    ['skill/check-escapes.mjs', ['--self-check']],
    ['skill/check-declarations.mjs', ['--verify-adapters', '--offline']],
    ['runner/donegate-fixtures.mjs', []]
  ];
  const fails = [];
  try {
    for (const [scriptRel, args] of steps) {
      const r = spawnSync(process.execPath, [join(outDir, scriptRel), ...args], { cwd: outDir, encoding: 'utf8', timeout: 180000 });
      if (r.error || r.status !== 0) {
        const tail = (r.stderr || r.stdout || '').trim().split(/\r?\n/).slice(-8).join(' | ');
        fails.push(`${scriptRel} ${args.join(' ')} → exit=${r.status}: ${tail}`);
      }
    }
  } finally {
    if (needsTempGit) rmSync(join(outDir, '.git'), { recursive: true, force: true });
  }
  return { ok: fails.length === 0, fails };
}

export function buildPublicBundle(rootDir, outDir, opts = {}) {
  const verPath = join(rootDir, 'VERSION');
  if (!existsSync(verPath)) return { exitCode: 3, error: '缺 VERSION 文件（仓库根）' };
  const pkgVersion = readFileSync(verPath, 'utf8').trim();
  for (const rel of ['CHANGELOG.md', 'LICENSE', 'docs/public-README.md', 'docs/public-AGENTS.md']) {
    if (!existsSync(join(rootDir, rel))) return { exitCode: 1, error: '缺必需文件：' + rel };
  }
  bpPrepareCleanOutDir(outDir);
  const copyRes = bpCopyPayloadItems(rootDir, outDir);
  if (copyRes.error) return { exitCode: 1, error: copyRes.error };

  bpWriteRootGeneratedFiles(rootDir, outDir, pkgVersion);
  const downgraded = bpDowngradePrivateMarkdownLinks(outDir);
  const pkgFiles = readdirSync(outDir, { recursive: true })
    .map((x) => x.split(sep).join('/'))
    .filter((x) => x !== '.git' && !x.startsWith('.git/') && bpIsRegularFile(join(outDir, x)));
  const marked = bpAnnotateMentionsInFiles(outDir, pkgFiles);
  const { mentions, dangling } = bpCollectDanglingMentions(outDir, pkgFiles);
  const { links, dead } = bpAuditDeadMarkdownLinks(outDir);
  const parity = auditPublicBundleParity(rootDir, outDir);
  const totalKB = Math.round(pkgFiles.reduce((s, x) => s + statSync(join(outDir, x)).size, 0) / 1024);

  if (!opts.quiet) {
    bpPrintBuildSummary(rootDir, outDir, pkgVersion, copyRes.copied, pkgFiles, totalKB, {
      downgradedCount: downgraded.length, links, deadCount: dead.length,
      mentions, markedCount: marked.length, danglingCount: dangling.length,
      parityOk: parity.ok, parityFailCount: parity.fails.length
    });
  }
  if (dead.length > 0) {
    return { exitCode: 1, dead, dangling, parityFails: parity.fails, error: 'RESULT: 公开包里还有死链——不许发' };
  }
  if (dangling.length > 0) return { exitCode: 1, dead, dangling, parityFails: parity.fails, error: 'RESULT: 还有提到却找不到、也没注明的路径——不许发' };
  if (!parity.ok) return { exitCode: 1, dead, dangling, parityFails: parity.fails, error: 'RESULT: 公开包同构校验未通过：\n  - ' + parity.fails.join('\n  - ') };
  if (opts.verifyRuntime) {
    const rt = verifyPublicBundleRuntime(outDir);
    if (!rt.ok) return { exitCode: 1, dead, dangling, parityFails: rt.fails, error: 'RESULT: 公开包运行态自检未通过：\n  - ' + rt.fails.join('\n  - ') };
  }
  return { exitCode: 0, fileCount: pkgFiles.length, totalKB, dead, dangling, parityFails: [] };
}

function bpRunCli(argv) {
  const verifyRuntime = argv.includes('--verify-runtime');
  if (argv.includes('--dry-check')) {
    const tmp = mkdtempSync(join(tmpdir(), 'dg-pub-dry-'));
    try {
      const res = buildPublicBundle(ROOT, tmp, { quiet: true, verifyRuntime });
      if (res.exitCode !== 0) {
        console.error(res.error);
        process.exit(res.exitCode);
      }
      const rtTag = verifyRuntime ? '、运行态自检全通' : '';
      console.log(`RESULT: PASS 公开包内存干跑全绿（${res.fileCount} 个文件 / ${res.totalKB} KB，单测全同步、ESM 零断链、零死链${rtTag}）`);
      process.exit(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  const outIdx = argv.indexOf('--out');
  const outDir = resolve(outIdx >= 0 && argv[outIdx + 1] ? argv[outIdx + 1] : join(ROOT, '..', 'DoneGate'));
  const res = buildPublicBundle(ROOT, outDir, { quiet: false, verifyRuntime });
  if (res.exitCode !== 0) {
    console.error(res.error);
    process.exit(res.exitCode);
  }
  console.log('RESULT: 公开包构建完成；包内相对链接全部可达，非链接路径提及也都可解析或已注明');
  process.exit(0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  bpRunCli(process.argv.slice(2));
}
