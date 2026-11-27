# `donegate-v4` 全局项目审查报告（基于 `HEAD` `2b2f1c6`）

> 审查基准：`HEAD = 2b2f1c6`（S10 收尾提交，`main` 分支，干净工作树） · 审查范围：S1–S10 变焦驾驶舱升级成果、用户七问评估、`cockpit_sota_plan.md` §三七条待核实线索及额外工程隐患。

---

## 结论先行总览

**一句话裁决：`donegate-v4` 是一套「底层工程纪律与抗作弊判定机制极硬核，但对外产品叙事分裂、核心契约过载且自身尚未在自身契约上走完闭环」的高成熟度工程原型（90 分的内核与门禁基础设施 + 60 分的自身狗粮闭环与边界清晰度）。**

### S1–S10 变焦驾驶舱升级量化成果

在 S1–S10 阶段中，驾驶舱完成了从静态图谱浏览向「可量化任务定位 + 骨架压缩 + 预算控制 + 多跳影响雷达 + 零依赖 stdio MCP」的跃迁：

| 维度 | 升级前基线（`grep` / 原生 `fts`） | 升级后现状（`HEAD` `2b2f1c6`） | 净收益 / 验证状态 |
|---|---|---|---|
| 全集定位 `Recall@5`（142 题） | `grep 59.2%` · `fts 57.0%` | **`locate 77.5%`**（`MRR 0.618` vs `0.439`） | **`+18.3 pp`**（达标线 `>= +15 pp`） |
| 隐藏依赖 `Recall@5`（17 题） | `grep 5.9%` · `fts 5.9%` | **`locate 64.7%`**（`R@10 76.5%`） | **`+58.8 pp`**（验证 PPR 跨文件传播） |
| 单题平均输出成本 | `grep 1560.4 tok` | **`locate 1015.4 tok`** | **节省 `34.9%`**（低于基线上限） |
| Agentless 骨架视图压缩率 | 无骨架中间层 | **S4b 224 文件 `84.60%` / `HEAD` 229 文件 `84.49%`** | `tests/stage21` 永久锁定 `>= 80%` |
| MCP 与测试回归基线 | 仅 CLI 子进程调用 | **零依赖双帧 stdio MCP（`dg_brief`/`dg_locate`/`dg_zoom`/`dg_impact`）** | Vitest **`42/195`**、防伪自检 **`30/30`** 全绿 |

### 核实方法与口径说明

1. **驾驶舱三级核查链路**：本报告严格经由升级后的驾驶舱命令完成下钻与抽样实证——`node runner/donegate.mjs brief`（全局与拓扑水位）→ `locate` / `zoom <target> --skeleton`（候选定位与接口骨架）→ `zoom <file:start-end> --source`（源码真源逐行核对），并辅以 `status`、`graph`、`gaps`、`impact` 与门禁工具实测输出。
2. **双 Token 口径区分**：`discoverHermeticGraph`（`runner/core/context-router.mjs`）按 `Math.ceil(chars / 4)` 统计全仓 13 张契约合计 **`661,082` router tok**；而 S2–S8 驾驶舱预算与评测体系 `estimateTokens()` 按中文混排口径 `Math.ceil(chars / 3)` 统计，全仓对应 **`881,526 tok`**。下文均明确标注具体口径。

---

## 第一部分 · 用户七问结构化裁决

### 1. 设计好不好？

**裁决：核心确定性治理设计非常好，但产品顶层概念堆叠过重，导致内核纯粹性与外围形态之间出现张力。**

- **强项**：
  1. **抗 AI 作弊机制抓住了真实痛点**：五状态六栏现算、四值退出码（`0=通过 / 1=判否 / 2=环境事故 / 3=无法判断`）、`criteriaHash` + 三件套 SHA-256 互哈希防伪、禁止写方自签（`G-10`）、`teeth` 有牙变异（`breakPatch`）以及基于真实翻车案例沉淀的 `escapes.jsonl`（E01–E08）正负回归闭环，形成完整可复算证据链。
  2. **极简基础设施约束**：`package.json` 零运行时第三方 `dependencies`（仅 `vitest` 与 `@stryker-mutator/*` 为 `devDependencies`），Node 26 原生 `node:sqlite` 驱动 `codebase-memory-mcp` 图谱索引，Windows 优先兼容且 `runner/cockpit/cockpit-mcp.mjs`（292 行）手写双帧 stdio JSON-RPC 2.0。
  3. **定量驱动演进**：不凭主观体感改导航，而是先建 `tools/cockpit-nav-eval.mjs` + `tests/cockpit-nav-eval/hidden-deps.json` 142 题基准与 `baseline.json` 棘轮（`tolerance = 0.02`），再用消融实验验证入度阻尼 PPR（`inDeg^0.35`）与骨架视图收益。
- **短板**：
  1. 形态过度扩张：同一仓库同时承载「纯判定 CLI 核 + 三级变焦驾驶舱 + stdio MCP + 无限画布工作台 + UI 美学工坊 + DSH Web 宿主插件 + Git Worktree 过夜挂机台」，边界日益臃肿。
  2. 早期阈值与现状失配：`thresholds.json:11` 仍锁 `"maxContracts": 8`，而仓库现行已拆为 `13` 张契约卡。

### 2. 代码是否简洁？

**裁决：工程硬约束达标且极度克制，但存在局部文件逼近行限、11 个复杂度触顶函数与偏肥前端拼装文件。**

- **强项**：
  1. 复杂度与防压行全绿：`node skill/check-commit-hygiene.mjs --audit-repo` 实测 `225` 个 JS/TS 文件中 **0 个超标（`> 25`）**、**0 处 `C4g` 压行**。
  2. 核心子模块严格受控：`runner/core/` 下 `46` 个 `.mjs` 物理行数全部 `<= 350` 行，0 违规。
  3. 无冗余依赖与零死链：`npx dependency-cruiser` 扫描 `244` 模块、`1033` 条依赖 0 违规；`node skill/check-module-integrity.mjs` 扫描 `318` 个 JS/ESM 与 `70` 个 JSON/JSONL 全绿。
- **短板**：
  1. **软预警堆积与触顶函数**：全仓存在 `86` 个软预警文件、共 **`193` 个认知复杂度 `16–25` 函数**（`C = 20–24` 占 `66` 个、`C = 16–19` 占 `116` 个），其中 **`11` 个函数恰好踩在 `C = 25` 硬顶线上**（如 `runUiLiveEvaluation`、`buildPublicBundle`、`runVerifyAdapters`、`vcInspectSingleVerdict`、`ckrRenderContractDetail`、`loadCanvasExtraNodes`、`pickPackageExportEntry` 等）。
  2. **贴线核心文件**：`runner/core/progress.mjs`（`349` 物理行 / `336` 有效行）距 `350` 行红线仅余 `1` 行，`runner/core/cockpit-cbm.mjs`（`348 / 327`）仅余 `2` 行，`ast-stub.mjs`（`344`）仅余 `6` 行。
  3. **偏肥前端与校验脚本**：至少 `10` 个非 core 文件超过 `600` 有效行预警线，最高为 `runner/atlas/ui-shell.mjs`（`819` 有效行 / `867` 物理行，逼近 `850` 硬限）与 `runner/dsh/deps/workflow-deps.mjs`（`869` 物理行 / `810` 有效行）。

### 3. 设计是否优秀？

**裁决：在「确定性工程门禁」和「AI 上下文工程（驾驶舱 + 密封切片）」两个技术维度达到优秀水平，但在「概念聚焦」与「自举验证」上扣分明显。**

- **优秀之处**：
  1. **上下文经济性设计先进**：`slice` 400k 五段预算（0-Hop `160k` + 1-Hop 只读存根 `48k`）、`locate`（`1015.4 tok/题`）、`zoom --skeleton`（`84.49%` 压缩）与 `--budget` 按段提示截断构成业界少见的定量上下文工程体系。
  2. **生态扩展与生命周期隔离**：`skill/adapters/_shared.mjs`（IoC `runAdapter`）+ `npm-cells/<id>/` 隔离池 + `ledger.json` 三批淘汰台账，有效解决多工具版本冲突与外部扫描器越权下结论问题。
- **扣分之处**：
  1. 历史包袱未清理干净（`commands-a/b.mjs`、`provisional: true`、旧注释与过时文档数字）。
  2. `verdict-core` 边界被持续塞入非判定功能，削弱了「小而锋利的无头判定核」这一核心设计美感。

### 4. 结构是否清晰？

**裁决：静态依赖图已实现严格无环 DAG 与 100% 契约覆盖，但契约内部职责内聚度（`verdict-core`）与底层语义纯洁度（`shared-primitives`）受损。**

- **强项**：
  - `node runner/donegate.mjs graph` 实测覆盖率 **`100%`（`227/227`）**、孤儿文件 `0` 个、空契约 `0` 个、红线/虚线 `0` 条，0 强连通环。
  - `.dependency-cruiser.cjs` 10 条规则 0 违规，`tests/stage17-architecture-elegance.test.mjs` 将 0 环、100% 覆盖与 `<= 80%` 容量水位固化为永久回归测试。
- **短板**：
  1. `verdict-core` 横跨「核心判定/命令 + CBM 图谱排序骨架 + 密封切片/Louvain/AST + DOM 隐式耦合/雷达 + 多模型投票」五大异构子域，甚至在 `runner/core/dom-wiring-graph.mjs:6-32` 硬编码 `runner/atlas/*.mjs` 路径。
  2. `shared-primitives`（L0）为打破 4 卡互引环而被迫吸收 `check-decisions`、`check-stage`、`install-hooks`、`lint-edit` 等高层治理脚本（详见线索 5）。
  3. 存在「运行时 `L0–L5` 六层」与「契约拓扑 `L0–L7` 八层」两套并存但未在文档中澄清的分层口径（详见线索 6）。

### 5. 是否符合自身规范？

**裁决：自动化硬门禁高度合规，但存在 4 类明确的自身规范违例与漂移项，说明人工维护文档/头注与存量命名检查尚有盲区。**

- **实测合规项**：`dependency-cruiser`（0 违规）、`check-commit-hygiene --audit-repo`（0 复杂度超标）、`check-module-integrity`（全绿）、`gen-feature-overview --check`（一致）、`check-doc-budgets`、`check-terminology`、`check-ai-habits`、`build-public --dry-check`（350 文件 0 死链）、`npx vitest run`（`42/195` 全绿）。
- **明确不符项**：
  1. **违反 `AGENTS.md:45`「禁 `-[a-z].mjs` 机械切片」**：`runner/core/commands-a.mjs`（5 行）与 `commands-b.mjs`（9 行）仍活跃存在于 `HEAD`（线索 3）。
  2. **16 处文件头注释失真**：4 个文件实际行数超顶部 `<= N 行` 自述、1 个文件归属写错（`skill/lint-edit/remediation.mjs:1`）、11 个 `verdict-core` 文件仍错标 `L0` 或 `L2`（线索 7）。
  3. **多处文档/阈值计数器漂移**：`thresholds.json:11`（`maxContracts: 8` vs 13）、`HANDOFF.md`（8 契约/28 判据/26 工具 vs 13/33/31）、`runner/donegate.mjs:32`（`八个` vs 9 个快捷入口）、`README.md:96`（`215` 文件 vs `232`/`225`）、`cockpit-commands.mjs:185`（旧三步字典与 `1-Hop`）。
  4. **自身未走完 `freeze → teeth → check → reviewpack` 契约主闭环**（线索 4）。

### 6. 可扩展性如何？

**裁决：外部扫描器与工作流生态可扩展性极佳，AI 宿主集成已标准 MCP 化；但核心契约容量逼近分片阈值，且文档同步机械成本偏高。**

- **强项**：
  1. **适配器扩展工程化**：`skill/new-adapter.mjs` 支持 6 种原型（`scanner / generator / ui-extract / runtime-service / knowledge-skill / aggregator`），配合 `skill/adapters/_shared.mjs`、`adapters.registry.json` 与 `bricks/<tool>/capabilities.json`，已稳定接入 **31 个外部工具**与 **13 个声明式工作流**。
  2. **代理与前端解耦**：`cockpit-mcp.mjs` 为任何支持 MCP 的宿主提供标准化工具接口；L5 组合根（`runner/donegate.mjs`）与 `dashboard-hook.mjs` IoC 模式保持了宿主与判定核解耦。
- **扩张瓶颈**：
  1. `verdict-core` 已占用 `160k` 胶囊上限的 **`70.3%`**（距 `stage17` 的 `80%` 红线仅余 `< 10%` 缓冲），后续新能力不能再直接塞进 `runner/core/`。
  2. 多份文档（`README.md`、`HANDOFF.md`、`docs/功能总览.md` 等）存在硬编码数字校验，每次增减适配器/契约/命令都需同步刷新多处，人工遗漏极易造成漂移。

### 7. 能否解决自身要解决的问题？

**裁决：对「AI 工程防偷懒、防盲改崩老代码、精准文件定位与上下文隔离」能解决核心问题；但对「对外宣称的零基础 Vibecoder 易用性」以及「用自身契约体系管住自己」存在显著落差。**

- **已验证能解决的部分**：
  1. **防盲改与省上下文**：`locate` 将零词汇重叠隐藏依赖的 `Recall@5` 从 `5.9%` 抬升至 `64.7%`（全集 `77.5%`、省 `34.9%` token）；`impact` 多跳反查可顺 `IMPORTS` 链追到跨跳单测；`slice` + `check-node --receipt` 将子代理施工收束在密封胶囊与受控回执内。
  2. **防假绿与代码劣化**：`lint-edit`、四维复杂度门禁、`dependency-cruiser` 与 `check-escapes --self-check` 切实守住了 232 个模块、0 环、0 超复杂度。
  3. **合成仓生命周期闭环有效**：`check-ai-habits.mjs` `H2` 在独立临时 4 契约仓中已实证无 `--skip-gates` 的 `freeze → teeth → check → re-freeze` 全链路可跑通。
- **尚未解决的缺口**：
  1. **「医生没给自己做完体检」**：DoneGate 本身 `13` 张契约全 `provisional: true`、`33` 条判据全 `unverified`、`0` 个 `functions/*.json`、`reviewpack/` 缺失——自身版本交付仍依赖单测与 `check-escapes`，而非自身冻结契约与盲审工作流。
  2. **「受众门槛错配」**：`INTENT.md` 锚定的「三个月以上长周期开发者」完全能驾驭这套强约束系统；但 `README.md` 宣称面向「不懂写代码的 Vibecoder」，而系统实际包含 13 契约、`INTENT/CONSTRAINTS`、四值退出码、数十条规则与 `teeth/judge` 概念，门槛与承诺之间存在落差。

---

## 第二部分 · 计划书 §三 七条待核实线索逐条裁决

### 线索 1：定位漂移（`INTENT.md` / `donegate/SKILL.md` vs `README.md`）

- **裁决：确认**
- **证据链**：
  1. `INTENT.md:9`（服务谁）明确限定：「一个人维护周期三个月以上的项目、把代码交给 AI 会话写、并且必须向未来的自己或接手者交代『哪些真验过』的开发者。」
  2. `INTENT.md:21,23`（明确不做什么）：`- 不做代码生成与自动重构。`、`- 不承诺让 AI 写得更快。`
  3. `donegate/SKILL.md:4,7,23` 同样强调：「把『这一轮做完没有』从人回忆改成冻结判据加一次真实运行」，`NOT for: 前端手感与体验类需求（判不成一条命令）、一次性小改、团队协作与权限、需求管理`，且「不替你写代码、也不承诺加速」。
  4. 与之相反，`README.md:5,11,18,21,85`（及同步的 `docs/public-README.md`）定位为「**专为不懂写代码的 Vibecoder 打造的『AI 工程监理 + 可视化产品指挥台』**」，重点推销「所见即所得 UI 看板（去 AI 味美学秒切、假动作一键升级真后端）」与「🌙 挂机（AI 在隔离沙箱逐个模块写代码）」。
  5. `docs/命名与定位.md:39,87` 证实这是 2026-11-20 故意采用的双面策略（「把 vibe coding 留在定位语里」+「README 面向 Vibecoder 写法」）；`README.en.md:5-7` 主定位偏向确定性工程门禁，仅在末行 `L63` 转回中文 Vibecoder 指南。
- **补充说明**：内核契约逻辑与技能文档锚定「长周期严肃开发者」，对外中文主页却主打「零基础 Vibecoder 自动写代码挂机」，这直接解释了产品形态膨胀与受众门槛认知冲突的根源。

### 线索 2：`verdict-core` 范围膨胀（非判定职责占 61% 容量）

- **裁决：部分成立（内部非判定职责严重膨胀完全属实；「全仓占 61%」口径有误，已修正）**
- **证据链**：
  1. `node runner/donegate.mjs brief` 与 `discoverHermeticGraph` 实测：`verdict-core` 辖 `50` 个源码模块（`contracts/verdict-core/contract.json` `scope[]` 含 `runner/core/` 及 6 个顶层 `runner/*.mjs`），占全仓 13 张契约总规模（`228` 模块 / `661,082` router tok）的 **`17.0%`**（`112,542` router tok；`estimateTokens` 口径 `150,074 tok`），并非占全仓 61%。
  2. 按单卡 **`160k` 胶囊上限**计算，`verdict-core` 在 S2–S7 迁入图谱排序与骨架前约占 **`~61%`**（约 `97k / 160k`），在 `HEAD` `2b2f1c6` 已升至 **`70.3%`**（`brief` 进度条显示 `70%`），是全仓 13 张契约中体积最大且最接近 `80%` 分片警戒线的卡片。
  3. 对 `verdict-core` 内部 50 个模块按职责拆解（router tok 合计 `112,561`）：
     - **核心判定/状态/链/门/CLI 命令**：`27` 个文件（`54.0%` 文件 / **`50,844 tok` = `45.2%`**）。
     - **非核心判定职责合计**：**`23` 个文件（`46.0%` 文件 / `61,717 tok` = `54.8%`**），包含：
       - CBM 桥接/PPR 排序/骨架/边置信度/预算（`8` 文件 / `18,540 tok` = `16.5%`，如 `cockpit-cbm.mjs`、`cbm-rank*.mjs`、`cbm-skeleton.mjs`）；
       - 密封切片/Louvain 分片/AST 存根/Tarjan（`11` 文件 / `33,104 tok` = `29.4%`，如 `hermetic-capsule.mjs`、`capsule-shard-advisor.mjs:1-35`、`ast-stub.mjs`、`context-router.mjs`）；
       - DOM 隐式耦合与影响面雷达（`3` 文件 / `8,096 tok` = `7.2%`，`dom-wiring-graph.mjs`、`impact-radar.mjs`、`impact-multihop.mjs`）；
       - 门 5 多模型共识投票（`1` 文件 / `1,977 tok` = `1.8%`，`verify-consensus.mjs`）。
  4. **L1 向下硬编码耦合实证**：`zoom runner/core/dom-wiring-graph.mjs:1-35 --source` 证实，`L6-32` 的 `ATLAS_SUBPACK_DEFAULTS` 在 L1 无头核内直接硬编码了 `@scanner`、`@canvas`、`@uiboard`、`@workflow`、`@dsh-dock` 及其具体前端文件名（`runner/atlas/render-html.mjs`、`runner/dsh/host/serve-atlas.mjs` 等）。虽然绕过了 `dependency-cruiser` 的 `import` 检查，但构成了实质性的跨层字符串耦合。
- **勘误说明**：报告与后续拆分规划统一采用精确口径——「`verdict-core` 占全仓 `17.0%`，占 `160k` 胶囊上限 **`70.3%`**（S2–S7 前约 `61%`）；内部 **`23/50` 个模块（`54.8%` token）** 承担了非判定核职责」。

### 线索 3：违反自身命名禁令（`commands-a.mjs` / `commands-b.mjs`）

- **裁决：确认**
- **证据链**：
  1. `AGENTS.md:45` 明文规定：`runner/core/ 子模块 <= 350 行；单文件有效行 600/850（硬顶 1200），禁 -[a-z].mjs 机械切片。`
  2. 全仓扫描 `runner/`、`skill/`、`tools/` 所有 `.mjs` 文件，匹配 `-[a-z].mjs$` 的文件在 `HEAD` `2b2f1c6` 仍有且仅有 **`2` 个**：`runner/core/commands-a.mjs`（5 行）与 `runner/core/commands-b.mjs`（9 行）。
  3. `node runner/donegate.mjs impact runner/core/commands-a.mjs runner/core/commands-b.mjs` 实测确认，这两个重导出垫片仍被 `runner/core/index.mjs:3-4` 直接导入，且被 `tests/stage14-explore-track-promote.test.mjs:9-10` 与 `tests/stage15-exclusive-resource-scheduling.test.mjs:8` 绕过门面直接引用。
  4. **门禁漏检根因**：`skill/check-commit-hygiene.mjs:22` 定义了 `MECHANICAL_SHARD_RE`（含 `[-_][a-z]\.mjs`），但 `L297` 判断条件写为 `if (f.isNew && !isFixture && MECHANICAL_SHARD_RE.test(p))`，**仅拦截本次 diff 新增文件**；`--audit-repo` 不审计存量文件名，`skill/lint-edit.mjs` 亦未纳入该命名校验，导致历史遗留垫片长期逃逸。

### 线索 4：自我治理落差（13 契约全孤儿、33 判据全未验证）

- **裁决：确认（产品契约主闭环未在自身跑通；代码卫生与防伪自检确实在持续真跑）**
- **证据链**：
  1. **盘上契约与功能真值**：`node runner/donegate.mjs status` 与 `gaps` 在 `HEAD` `2b2f1c6` 实测输出：`本轮 33 项：通过 0、未通过 0、未验证 33`、`功能 0 项：有实现 0、孤儿功能 0、孤儿契约 13`、`缺口清单（共 46 条）`。
  2. **缺失产物**：`features/` 目录不存在；`functions/` 下 `.json` 为 `0` 个（`functions/README.md` 说明受 `INV-18` 需业主原话约束故暂空）；`contracts/*/contract.json` 共 `13` 份 **100% 标记 `"provisional": true`**；`reviewpack/` 不存在；`.donegate/evidence/` 为空。
  3. **`tools/verify-spec.mjs` 非产品验收**：源码 `L1-2` 自述「这是设计包的验收工具，不是产品实现」，仅读取 `设计/02-规格.md`、`设计/01-图.md` 与 `tools/classification.json`，测试脚本内局部函数 `classify(o)`（`L54`）与 `judgeOrder(...)`（`L206`），不导入或调用任何 `runner/core/` 代码。
  4. **`skill/check-ai-habits.mjs` H2 实测范围**：`cahH2RunLifecycleProbe`（`L136-196`）在系统临时目录新建**合成 4 契约仓**验证 `freeze → teeth → check → re-freeze`；`cahH2AuditSelfHostContracts`（`L233-246`）对本仓真实 `contracts/` **仅做静态就绪度预检**，不执行本仓 `teeth` 或 `check`。
  5. **`skill/check-escapes.mjs:492`**：`--self-check --project .` 校验 `donegate status` 时仅要求 `exitCode === 0 || exitCode === 1`，即使 33 项全 `unverified` 仍放行。
- **客观平衡说明**：上述缺口并不意味着本仓「无门禁裸奔」。相反，本仓的 `.githooks/pre-commit`、`dependency-cruiser`、`check-commit-hygiene`、`check-module-integrity`、`check-rot`、`check-ai-habits`、`check-escapes --self-check`（30 项）以及 `42` 组 `195` 条 Vitest 单测（含 S8 评测棘轮与 `verify-install`）均在真实持续运行并严格把关。真正缺位的是「业主签字冻结自身功能/契约 → 跑通本仓 `teeth` 与 `check` → 生成 `reviewpack/` 盲审归档」的 DoneGate 产品主闭环。

### 线索 5：`shared-primitives` 收纳门禁脚本（疑为破环而做的归属调整）

- **裁决：确认**
- **证据链**：
  1. `contracts/shared-primitives/contract.json:3-21` 在 `scope[]` 中除 `runner/shared/`（3 个文件）外，还纳入了 `15` 个 `skill/` 文件，其中包括 **`check-decisions.mjs`、`check-declarations.mjs`、`check-stage.mjs`、`check-terminology.mjs`、`install-hooks.mjs`、`lint-edit.mjs`、`preflight-subagent.mjs`、`cognitive-complexity.mjs`、`commit-hygiene-metrics.mjs`** 等门禁与钩子工具。
  2. **静态导入依赖链实测**：
     - L1 `verdict-core` 直接导入它们：`runner/core/gate-checks.mjs` → `skill/check-stage.mjs`；`runner/core/cmd-lifecycle.mjs` → `skill/install-hooks.mjs`；`runner/core/cmd-teeth.mjs` / `state-calc.mjs` / `run-stage.mjs` → `skill/check-declarations.mjs`；
     - L5 `donegate-cli` 直接导入它们：`runner/donegate.mjs` → `skill/lint-edit.mjs`、`skill/preflight-subagent.mjs`；`runner/cockpit/cockpit-index.mjs` → `skill/commit-hygiene-metrics.mjs`；
     - 而 L6 `gate-tooling`（`check-ai-habits.mjs`、`check-escapes.mjs`）反过来依赖 L1 `runner/core/` 与 L5 `runner/donegate.mjs`。
  3. **官方决策印证**：`contracts/shared-primitives/contract.json:4`（`why` 字段）与 `decisions/2026-11-27-01-六层严格无环金字塔与全仓复杂度清零.md:10,18` 明确记录：此前存在 4 卡互引环 `[gate-tooling ⇄ verdict-core ⇄ dsh-orchestrator ⇄ atlas-workbench]`，将这批被 L1/L5 调用的脚本下沉至 L0 `shared-primitives` 才彻底打破互引环。
- **补充说明**：这组脚本自身均零向上依赖（仅用 `node:*` 及同层原语），从图论依赖角度确属叶节点；但从领域语义看，L0「纯叶原语底座」因此混入了 Git 钩子安装、ADR 五段检查、术语校验与子代理健康探针等治理逻辑。

### 线索 6：层数口径不一致（`6 层` vs `L0–L7` 8 层 vs `L0–L5`）

- **裁决：部分成立（两套并发计算的体系真实存在，导致文档同句矛盾与中英文表格缺层）**
- **证据链**：
  1. **`.dependency-cruiser.cjs:2,4,47-87`** 确实强制锁定了 **`L0 → L5` 六层**，但其规则仅覆盖 `runner/` 内部 6 个目录层级（`L0 shared/`、`L1 core/ & dsh/deps/`、`L2 dsh/uiboard/`、`L3 dsh/autopilot/`、`L4 atlas/`、`L5 cockpit/ & donegate.mjs & dsh/host/`），**未涵盖 `skill/` 与 `tools/`**。
  2. **运行时动态计算为 `L0–L7` 八层**：13 份 `contracts/*/contract.json` 均未显式定义 `layer` 字段。`runner/cockpit/cockpit-commands.mjs:62-78`（`ckcComputeContractLayers`）与 `runner/core/graph-edges.mjs:142-169`（`ge3ComputeLayerGroups`）按 `dependsOn` 最长路径深度动态算层：由于 `gate-tooling` 依赖 `L5 donegate-cli` 被算作 **`L6`**、`publish-tooling` 依赖 `gate-tooling` 被算作 **`L7`**，最终在 `brief` 与 `graph` 输出 **`L0–L7`（8 层）**。同时，`atlas-canvas`（物理目录 `runner/atlas/`，架构上属 L4）因 `dependsOn: []` 被动态算成 `[L0]`。
  3. **文档具体矛盾位置**：
     - **`README.md:96`** 与 **`docs/public-README.md:96`**：同一句内自相矛盾——标题写「严格单向无环**六层**架构」，紧接着写「全仓拆分为 **L0 → L7** 13 张均衡无环契约卡」；
     - **`README.en.md:12` vs `44-51`**（及 `docs/public-README.en.md`）：总述写 `L0 → L7`，架构表却只列 `L0–L5`（遗漏 `L6 gate-tooling` 与 `L7 publish-tooling`）；
     - **`decisions/2026-11-27-01-...md:1,18,22,32`**（历史文件，按规不改）把 13 张契约卡整体写成 `L0–L5`（六层），而 **`decisions/2026-11-27-02-...md:19`** 记为 `L0–L7`（8 层）；
     - `CHANGELOG.md:11,15`、`functions/README.md:5`、`HANDOFF.md:40` 沿用「六层」指代 13 卡金字塔；`docs/功能总览.md:50-59` 仅 6 张契约标题自带 `[Lx]` 层号，其余 7 张无层号。

### 线索 7：文件头注释失真（全仓 `runner/` + `skill/` 234 个 `.mjs` 扫描）

- **裁决：确认（含 2 处路径勘误）**
- **路径勘误**：
  1. 原线索所提 `runner/core/schema-lite.mjs` 实际位于 **`skill/schema-lite.mjs`**；
  2. 原线索所提 `skill/remediation.mjs` 实际位于 **`skill/lint-edit/remediation.mjs`**（`skill/lint-edit.mjs` 顶部未写行数或归属）。
- **全仓逐文件核实证据链（通过 `zoom --source` 抽检与全量前 10 行扫描）**：
  1. **自称行数上限超标（`4 / 57` 个声明超标，`7.0%`）**：
     - `skill/schema-lite.mjs:1`：自称 `≤80 行`，实际 **`143` 物理行**（含尾空行 144）；
     - `runner/core/teeth-ach.mjs:1`：自称 `<= 240 行`，实际 **`247` 物理行**；
     - `runner/core/verify-consensus.mjs:1`：自称 `<= 140 行`，实际 **`173` 物理行**（含尾空行 174）；
     - `runner/dsh/autopilot/autopilot-state.mjs:2`：自称 `<= 260 行`，实际 **`279` 物理行**。
  2. **契约归属注释错误（`1 / 2` 个声明错误）**：
     - `skill/lint-edit/remediation.mjs:1`：自称 `自动继承 gate-tooling 归属`，实际 `skill/lint-edit.mjs` 已划入 `contracts/shared-primitives/contract.json` `scope[]`，`zoom skill/lint-edit/remediation.mjs` 实测归属 **`shared-primitives`**。
  3. **层级标签错标（`11` 个 `verdict-core` 文件错标自身层级，实为 `L1`）**：
     - **9 个仍自称 `L0`**（L0 拆分前旧注）：`runner/core/chain.mjs:1`、`context-router.mjs:1`、`contract.mjs:1`、`criterion-eval.mjs:1`、`gate-checks.mjs:1`、`gates.mjs:1`、`project-loader.mjs:1`、`state-calc.mjs:1`、`runner/engine.mjs:1`；
     - **2 个仍自称 `L2`**（更早期内部子层号）：`runner/core/capsule-shard-advisor.mjs:1`、`runner/core/hermetic-capsule.mjs:1`。

---

## 第三部分 · 额外核实到的漂移、热点与未验证边界

除 §三 七条线索外，本轮使用驾驶舱与门禁审计还核实到以下影响真实可维护性与一致性的事实：

### 1. CLI 提示与文档计数漂移（已实测定位）

| 文件与行号 | 当前旧表述 | 实测真值 |
|---|---|---|
| `runner/donegate.mjs:32` | `十二条命令 + 八个驾驶舱与微门禁快捷入口` | `L51-59` 实际列出 **9 个** 快捷入口（S3 加 `locate`、S9 加 `mcp` 后未同步） |
| `runner/cockpit/cockpit-commands.mjs:185,130` | `brief` 仍输出旧三步寻路字典且 `L130` 写 `无截断 1-Hop 单测反查` | S6 已升级 `≤3 跳` 多跳反查，S10 `AGENTS.md` 已更新为 `locate → zoom --skeleton → zoom --source` 且新增 `mcp` |
| `README.md:96`、`CHANGELOG.md:19`、`skill/build-public.mjs:343` | 写 `215 个 JS/TS 文件` | `brief` 对账 `232` 个源码模块，`check-commit-hygiene --audit-repo` 扫 `225` 个 JS/TS 文件 |
| `HANDOFF.md:18,40-41` | 正文写「八个契约（共 28 条判据）」「外部工具 26 块」 | 实际已是 **13 张契约 / 33 条判据 / 31 块适配器**（同文件表格已部分改写但正文残留冲突） |
| `thresholds.json:11` | `"maxContracts": 8` | 全仓已有 `13` 张契约（超出早期配置上限） |

### 2. 工程热点、复杂度逼近与慢测/MCP 鲁棒性边界

1. **接近物理行上限的 core 文件（vs `350` 行红线）**：`runner/core/progress.mjs`（`349`）、`runner/core/cockpit-cbm.mjs`（`348`）、`runner/core/ast-stub.mjs`（`344`）、`runner/core/barrel-stub-enrich.mjs`（`338`），再增 1–2 行即触发 `lint-edit` 硬拦。
2. **11 个 `C=25` 触顶函数与 10 个超 600 有效行文件**：详见第一部分第 2 问，其中 `runner/atlas/ui-shell.mjs`（`819` 有效行）距 `850` 硬限仅余 `31` 行；`runner/dsh/deps/workflow-deps.mjs`（`869` 物理 / `810` 有效）为全仓最长生产文件。
3. **慢测并发超时敏感性**：
   - `tests/verify-install.test.mjs:73-118`（真机安装验真）：实测耗时约 `33s–40s`，距 `45000ms` 超时上限仅余 `5s–12s` 缓冲；
   - `tests/stage18-cockpit-nav-eval.test.mjs`：全量跑 142 题耗时约 `35.4s`；
   - `tests/stage22-cockpit-mcp.test.mjs:60`：`nextMessage` 默认单消息 `10000ms` 超时，在 Vitest 高并发负载下可能对子进程冷启动抖动敏感。
4. **`runner/cockpit/cockpit-mcp.mjs` 两处协议校验细节**：
   - `MCP_TOOLS`（`L25,40,53`）在 Schema 中声明了 `additionalProperties: false`，但 `buildLocateOrBriefArgv`（`L134-147`）与 `buildZoomOrImpactArgv`（`L163-176`）运行时未拒绝未知多余字段；
   - `consumeNextFrame`（`L114`）仅把 `{`（`0x7b`）或 `[`（`0x5b`）开头行当作 NDJSON 帧，若客户端发送非 `{`/`[` 开头的有效 JSON 标量行（如 `123\n` 或 `true\n`），`L118-124` 会直接按流式错误返回 `-32700 Parse error`，而非解析后由 `dispatchRpcMessage`（`L211-212`）统一返回 `-32600 Invalid Request`。

### 3. 本轮验证状态与未重跑边界（如实披露）

- **在 `HEAD` `2b2f1c6` 实测确认项**：驾驶舱全命令（`brief`、`locate`、`zoom --skeleton|--source`、`status`、`graph`、`gaps`、`impact`）、全仓骨架压缩率（`229` 文件 `84.49%`）、`dependency-cruiser`（0 违规）、`check-commit-hygiene --audit-repo`（`225` 文件 0 超标）、`check-module-integrity`（全绿）、`gen-feature-overview --check`（通过）、`check-rot`、`check-terminology`、`check-ai-habits`、`check-doc-budgets`、`build-public --dry-check`、`vitest`（`42/195`）与 `check-escapes --self-check`（`30/30`）。
- **未在 `HEAD` `2b2f1c6` 后单独重跑的独立脚本**：`node runner/self-test.mjs`、`node runner/donegate-fixtures.mjs`、`node runner/dsh-fixtures.mjs` 以及 `node tools/cockpit-nav-eval.mjs --only grep,fts,locate --k 10`（本报告引用的 142 题数值来自 S8 提交 `8d9d27f` 固化的 `docs/驾驶舱导航评测.md` 与 `tests/cockpit-nav-eval/baseline.json`，其中 `stage18` 单测已在 `2b2f1c6` 回归通过）。此外，此前子代理单独执行 `check-escapes --self-check` 时 `runner/atlas-fixtures.mjs` 曾出现单次长耗时等待，后续须纳入专项稳定观察。
