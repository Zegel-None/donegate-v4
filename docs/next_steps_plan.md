# `donegate-v4` 下一步整改与演进计划（P0–P3）

> 制定依据：`docs/project_audit_report.md`（基于 `HEAD` `2b2f1c6`） · 执行原则：按 **P0 → P1 → P2 → P3** 分批推进，每批独立走完 `lint-edit`、Vitest 回归与 `check-escapes --self-check` 后提交，严守 `runner/core/*.mjs <= 350` 行、认知复杂度 `<= 25` 与单次提交预算。

---

## 优先级总览

| 优先级 | 阶段目标 | 解决的核心痛点 | 预计风险等级 |
|---|---|---|---|
| **P0** | 治理与契约自举止血 | 清理 `commands-a/b.mjs` 存量违例、对齐产品主定位、打通自身核心契约冻结与采证闭环 | 中（涉及测试与契约冻结签名） |
| **P1** | 架构边界拆分与口径/头注同步 | 剥离 `verdict-core` 非判定职责（`70.3%` 降负）、理顺 `shared-primitives` 治理脚本与层号口径、修复 16 处头注与文档漂移 | 中高（跨契约重构与公开仓同步） |
| **P2** | 复杂度降压、贴线模块拆分与 MCP 加固 | 拆解 `349/348` 行核心文件、11 个 `C=25` 函数与胖前端文件，加固慢测并发超时与 MCP 严格校验 | 低中（模块内部重构，接口不变） |
| **P3** | 长期演进与自动化防腐门禁 | 建立头注/计数/分层自动校验、双线产品拆仓或插件化、LSP 级引用置信度演进 | 低（增量增强） |

---

## P0 · 治理与契约自举止血（立即可做，最高优先级）

### P0-1：彻底清理 `commands-a.mjs` / `commands-b.mjs` 并补全存量命名门禁

- **对应审查项**：线索 3（违反 `AGENTS.md:45` 命名禁令）
- **目标文件**：
  - 删除：`runner/core/commands-a.mjs`、`runner/core/commands-b.mjs`
  - 修改：`runner/core/index.mjs`、`tests/stage14-explore-track-promote.test.mjs`、`tests/stage15-exclusive-resource-scheduling.test.mjs`、`contracts/verdict-core/contract.json`（若 `scope[]` 含旧项或关联存根）
  - 加固门禁：`skill/check-commit-hygiene.mjs`（`L297` 与 `--audit-repo` 模式）
- **改造方案**：
  1. 先查 `commands-a.mjs` 与 `commands-b.mjs` 各自重导出的源模块（`cmd-lifecycle.mjs`、`cmd-execute.mjs` 等）；
  2. 将 `runner/core/index.mjs:3-4` 改为直接从具体 `cmd-*.mjs` 重导出；将 `stage14`、`stage15` 测试改为经 `../runner/core/index.mjs` 导入；
  3. 删除 `commands-a.mjs` 与 `commands-b.mjs`；
  4. 在 `skill/check-commit-hygiene.mjs` 的 `--audit-repo` 中加入存量文件 `MECHANICAL_SHARD_RE` 扫描（不再仅限 `f.isNew`），同时在 `skill/lint-edit.mjs` 加入文件名规则检查。
- **验收命令**：
  - `npx vitest run tests/stage14-explore-track-promote.test.mjs tests/stage15-exclusive-resource-scheduling.test.mjs`
  - `node skill/check-commit-hygiene.mjs --audit-repo`
  - `node skill/check-module-integrity.mjs`
- **风险与回滚**：仅删除 2 个薄转发垫片，若测试遗漏某条重导出可立即在 `runner/core/index.mjs` 补齐；改 `--audit-repo` 扫描需先确认全仓仅此 2 处匹配 `-[a-z].mjs$`（已核实无其他匹配）。

### P0-2：拍板产品定位主轴并统一 `INTENT.md` / `README*` / `donegate/SKILL.md`

- **对应审查项**：线索 1（定位漂移）与用户 Q7（受众门槛错位）
- **目标文件**：`INTENT.md`、`README.md`、`docs/public-README.md`、`README.en.md`、`docs/public-README.en.md`、`donegate/SKILL.md`、`docs/命名与定位.md`
- **改造方案**（二选一由项目业主拍板，建议采用方案 A）：
  - **方案 A（推荐 · 双层叙事明确分工）**：确立「严肃长周期工程确定性门禁为核心内核，UI 看板与过夜挂机为可选可视化工作台」；保留 `INTENT.md` 与 `donegate/SKILL.md` 的硬核边界，将 `README.md` 首屏从「专为不懂写代码的 Vibecoder」调整为「面向长周期 AI 协作开发者的工程监理台，同时提供零门槛可视化看板上手路径」，避免出现「不做代码生成」与「AI 挂机逐模块写代码」直接自相矛盾。
  - **方案 B（彻底聚焦）**：若确认保留「全托管 Vibecoder 指挥台」对外主定位，则同步修订 `INTENT.md:21` 与 `donegate/SKILL.md:7,23`，明确区分「无头判定核不做代码生成」与「DSH 挂机编排器负责受控沙箱执行」。
- **验收命令**：
  - `node tools/check-rot.mjs`
  - `node skill/check-terminology.mjs`
  - `node skill/build-public.mjs --dry-check`
- **风险与回滚**：修改 `INTENT.md` 会更新其指纹（`INTENT=...`），新建决策记录时须同步引用新指纹；如仅调整文案，可直接 `git revert` 单次文档提交回滚。

### P0-3：启动 DoneGate 自身「功能清单 + 核心契约冻结 → `teeth` → `check` → `reviewpack`」自举闭环

- **对应审查项**：线索 4（13 契约全 `provisional: true`、33 判据全未验证、`functions/*.json = 0`）
- **目标文件**：`functions/*.json`、`contracts/{verdict-core,shared-primitives,donegate-cli,gate-tooling}/contract.json`（分批优先冻结核心 4 卡）、`thresholds.json`（将 `maxContracts` 从 `8` 校准为现行合理上限如 `16`）
- **改造方案**：
  1. 由业主逐字口述或签字确认 3–5 项核心功能清单写入 `functions/*.json`（严守 `INV-18`），先消除 `verdict-core`、`shared-primitives`、`donegate-cli`、`gate-tooling` 的孤儿状态；
  2. 为优先契约补充可机器判定且带 `breakPatch` 的 `obligations`（优先把 `check-escapes --self-check`、`dependency-cruiser`、`vitest` 核心集纳入真判据），移除 `"provisional": true` 并执行 `node runner/donegate.mjs contract freeze <id> --by <签字人>`；
  3. 逐项运行 `node runner/donegate.mjs teeth <id> <criterionId>` 与 `check <id>` 落盘真实 `.donegate/evidence/`，再通过 `verify pack` + 独立裁方 `verify apply` 产出首份 `reviewpack/`。
- **验收命令**：
  - `node runner/donegate.mjs status`（确认 `provisional` 契约数下降、`unverified` 与 `gaps` 实质性缩减）
  - `node runner/donegate.mjs gaps`
- **风险与回滚**：契约一旦 `freeze` 会锁定 `frozenHash`，后续修改 `scope[]` 须经规范变更或新契约流程，故建议先试点核心 4 卡，验证日常提交流程顺畅后再推广至其余 9 卡。

---

## P1 · 架构边界拆分与文档/头注同步

### P1-1：瘦身 `verdict-core`，剥离非判定职责与 DOM 硬编码耦合

- **对应审查项**：线索 2（`verdict-core` 内部 `54.8%` 非判定内容、胶囊占比 `70.3%`）
- **目标文件**：
  - `contracts/verdict-core/contract.json`、`runner/core/`、`runner/core/index.mjs`、`runner/core/dom-wiring-graph.mjs`
  - 建议新建独立契约（需同步评估 `thresholds.json` `maxContracts` 与 `stage17`）：
    1. `cockpit-graph-kernel`（L1，并行于或依赖 `verdict-core` 上下游视情况定）：承接 `cockpit-cbm.mjs`、`cockpit-cache.mjs`、`cbm-rank*.mjs`、`cbm-skeleton.mjs`、`cbm-export-truth.mjs`、`cbm-edge-trust.mjs`、`view-budget.mjs`、`impact-radar.mjs`、`impact-multihop.mjs`；
    2. `capsule-slicer`（L1）：承接 `hermetic-capsule.mjs`、`capsule-shard-advisor.mjs`、`capsule-markdown.mjs`、`ast-stub.mjs`、`barrel-stub-enrich.mjs`、`js-mask-lexer.mjs`、`python-imports.mjs`、`context-router.mjs`、`tarjan-scc.mjs`、`graph-edges.mjs`；
  - 解耦 DOM 硬编码：将 `runner/core/dom-wiring-graph.mjs:6-32` 的 `ATLAS_SUBPACK_DEFAULTS` 迁移至 `contracts/atlas-workbench/contract.json`（或工作台配置注入参数），L1 只读取契约 `subpacks` 字段与通用解析规则，彻底消除对 `runner/atlas/*.mjs` 具体文件名的硬编码。
- **验收命令**：
  - `node runner/donegate.mjs brief`（验证 `verdict-core` 胶囊占比回落至 `<= 45%`，0 环）
  - `npx dependency-cruiser --config .dependency-cruiser.cjs runner skill`
  - `npx vitest run tests/stage17-architecture-elegance.test.mjs`
- **风险与回滚**：拆卡会调整多处 `import` 路径与 `.dependency-cruiser.cjs` 规则，且新增契约会改变 `brief` 拓扑层数与 `docs/功能总览.md` 计数，务必拆成「先解耦 `dom-wiring-graph.mjs` → 再拆契约卡 → 再更新门禁/文档」3 个小步提交。

### P1-2：理顺 `shared-primitives` 中的治理脚本归属与架构层数口径

- **对应审查项**：线索 5（L0 混装 7 个治理脚本）与线索 6（`6 层` vs `L0–L7` 8 层口径混乱）
- **目标文件**：
  - 架构：`contracts/shared-primitives/contract.json`、`.dependency-cruiser.cjs`、`runner/cockpit/cockpit-commands.mjs`、`runner/core/graph-edges.mjs`
  - 文档：`README.md`、`docs/public-README.md`、`README.en.md`、`docs/public-README.en.md`、`CHANGELOG.md`、`HANDOFF.md`、`functions/README.md`、`docs/功能总览.md`
- **改造方案**：
  1. **治理原语独立成 L1 轻层或显式子契约**：将 `check-decisions.mjs`、`check-declarations.mjs`、`check-stage.mjs`、`check-terminology.mjs`、`install-hooks.mjs`、`lint-edit.mjs`、`preflight-subagent.mjs`、`commit-hygiene-metrics.mjs` 从 L0 `shared-primitives` 抽离为独立无上游业务依赖的 `gate-primitives`（L1，依赖 `shared-primitives`），既保持 DAG 零环，又还 L0「纯运行时底座原语（`io`/`hash`/`assert`/`runner/shared`）」以纯粹语义；
  2. **修正 `atlas-canvas` 被算作 L0 的拓扑歧义**：在 `contracts/*/contract.json` 或图层计算器（`ckcComputeContractLayers` / `ge3ComputeLayerGroups`）中引入显式 `layer` 或架构域锚定，避免物理目录在 `runner/atlas/`（运行时 L4）的 `atlas-canvas` 因无 `dependsOn` 而显示为 `[L0]`；
  3. **统一对外分层口径**：明确对外说明「`runner/` 运行时强制锁死 **`L0–L5` 六层**，全仓（含 `skill/` 门禁与 `publish-tooling` 出包层）按依赖深度展开为 **`L0–L7` 八层**」——修复 `README.md:96`、`docs/public-README.md:96` 同句混写「六层」与 `L0 → L7` 的矛盾，补全 `README.en.md:44-51` 与 `docs/public-README.en.md:44-51` 表格中的 `L6 gate-tooling`、`L7 publish-tooling`（保持 `decisions/` 历史文档不动）。
- **验收命令**：
  - `node runner/donegate.mjs graph`
  - `npx dependency-cruiser --config .dependency-cruiser.cjs runner skill`
  - `node skill/build-public.mjs --dry-check`
- **风险与回滚**：迁移 `shared-primitives` 子集前须同步在 `.dependency-cruiser.cjs` 核查 L1/L5 到新契约的允许方向；文档统一修改需注意 `check-ai-habits.mjs` H3 与 `tools/check-rot.mjs` 校验。

### P1-3：批量修复 16 处头注失真与 5 处文档/CLI 计数漂移

- **对应审查项**：线索 7（`4+1+11` 头注错误）与第三部分 §1（`donegate.mjs:32`、`brief` 字典等漂移）
- **目标文件**：
  - 4 个超行头注：`skill/schema-lite.mjs:1`（或拆回 ≤80 行 / 改注释上限）、`runner/core/teeth-ach.mjs:1`、`runner/core/verify-consensus.mjs:1`、`runner/dsh/autopilot/autopilot-state.mjs:2`
  - 1 个错误归属：`skill/lint-edit/remediation.mjs:1`（`gate-tooling` → `shared-primitives`）
  - 11 个错层注释：`runner/core/{chain,context-router,contract,criterion-eval,gate-checks,gates,project-loader,state-calc}.mjs:1`、`runner/engine.mjs:1`（`L0` → `L1`）；`runner/core/{capsule-shard-advisor,hermetic-capsule}.mjs:1`（`L2` → `L1`）
  - 漂移文案与配置：`runner/donegate.mjs:32`（`八个` → `九个`）、`runner/cockpit/cockpit-commands.mjs:130,185`（`brief` 字典补入 `locate`/`zoom --skeleton`/`mcp` 并将 `1-Hop` 更新为 `多跳（≤3 跳）`）、`README.md:96` / `CHANGELOG.md:19` / `skill/build-public.mjs:343`（`215` → 统一实测模块数或动态表述）、`HANDOFF.md:18,40-41`（统一 `13` 契约 / `33` 判据 / `31` 工具）
- **验收命令**：
  - `node runner/donegate.mjs lint-edit <每个改动文件>`
  - `node runner/donegate.mjs brief`
  - `node skill/check-escapes.mjs --self-check --project .`
- **风险与回滚**：需逐文件更新，并注意 `check-commit-hygiene.mjs` 单次提交生产文件 `<= 6` 的限制——建议按「头注批量校准（分 2–3 批）+ CLI/文档同步（1 批）」拆小提交（仅注释改动不影响运行时逻辑，如有测试断言 `brief` 文案需同步更新对应断言）。

---

## P2 · 复杂度降压、贴线模块拆分与慢测/MCP 加固

### P2-1：预防性拆解贴近 350 行红线的核心模块与 10 个胖文件

- **对应审查项**：用户 Q2（`progress.mjs` 349L、`cockpit-cbm.mjs` 348L、`ui-shell.mjs` 819 有效行）
- **目标文件**：
  - Core 贴线文件：`runner/core/progress.mjs`（349L）→ 将 HTML 进度页/面板渲染拼装拆出为 `runner/core/progress-render.mjs`；`runner/core/cockpit-cbm.mjs`（348L）→ 将查询辅助或二进制探测拆出为 `runner/core/cbm-probe.mjs`；`runner/core/ast-stub.mjs`（344L）与 `barrel-stub-enrich.mjs`（338L）预留拆分子模块计划。
  - 前端胖文件：`runner/atlas/ui-shell.mjs`（819 有效行，逼近 850 硬顶）、`runner/dsh/deps/workflow-deps.mjs`（869 物理 / 810 有效）、`runner/atlas/wb-events-actions.mjs`（800 有效行）按事件/模板职责做功能性拆分（严禁使用 `-[a-z].mjs` 命名）。
- **验收命令**：
  - `node runner/donegate.mjs lint-edit <拆分前后文件>`
  - `node skill/check-commit-hygiene.mjs --audit-repo`
  - `npx vitest run`

### P2-2：消解 11 个 `C = 25` 触顶函数，建立 `<= 20` 安全缓冲

- **对应审查项**：用户 Q2（11 个认知复杂度 `C=25` 函数）
- **优先目标**：`runner/core/verify-consensus.mjs` (`vcInspectSingleVerdict`, `C=25`)、`runner/core/context-router.mjs` (`loadCanvasExtraNodes`, `C=25`)、`runner/cockpit/cockpit-render.mjs` (`ckrRenderContractDetail`, `C=25`)、`skill/lint-edit.mjs` (`leCheckScaleAndComplexity`, `C=25`)、`skill/build-public.mjs` (`buildPublicBundle`, `C=25`) 等 11 个函数。
- **改造方案**：采用「早返回（Guard Clauses）+ 表驱动映射 + 小纯函数抽取」将嵌套深度降至 `<= 2`、复杂度压至 `<= 18`，严禁 `C4g` 压行。
- **验收命令**：`node skill/check-commit-hygiene.mjs --audit-repo --json`（验证 `C=25` 函数清零，软预警数下降）。

### P2-3：加固 `cockpit-mcp.mjs` 协议边界与慢测抗并发抖动

- **对应审查项**：第三部分 §2（`cockpit-mcp.mjs` 运行时校验细节、`verify-install` / `stage22` 超时缓冲）
- **目标文件**：`runner/cockpit/cockpit-mcp.mjs`、`tests/stage22-cockpit-mcp.test.mjs`、`tests/verify-install.test.mjs`
- **改造方案**：
  1. 在 `cockpit-mcp.mjs` 的 `buildLocateOrBriefArgv` 与 `buildZoomOrImpactArgv` 中增加未知键检查（如 `hasUnknownKeys(args, allowedKeys)`），让运行时行为与 Schema `additionalProperties: false` 严格一致，收到多余参数返回 JSON-RPC `-32602`；
  2. 优化 `consumeNextFrame`（`L114`）：对 NDJSON 模式下非 `content-length:`/`content-type:` 开头的完整行（含 `123\n`、`"abc"\n`、`true\n`、`null\n`），按整行交由 `JSON.parse` 判定——合法 JSON 标量交由 `dispatchRpcMessage` 统一返回 `-32600 Invalid Request`，语法非法 JSON 才返回 `-32700 Parse error`；
  3. 为 `tests/verify-install.test.mjs:118` 适当放宽并发冗余超时（或拆分为独立快速验证与完整沙箱验证）并复核 `runner/atlas-fixtures.mjs` 在 `--self-check` 中的执行耗时，防止在全量 `vitest` 并发期偶发超时。
- **验收命令**：
  - `npx vitest run tests/stage22-cockpit-mcp.test.mjs tests/verify-install.test.mjs`
  - `node runner/self-test.mjs`
  - `node runner/atlas-fixtures.mjs`

---

## P3 · 后续演进与持续监控门禁

1. **头注与动态计数自动化防漂移**：在 `skill/check-module-integrity.mjs` 或 `skill/lint-edit.mjs` 中增设可选/硬性检查——凡文件首 3 行显式声明 `<= N 行` 或 `[Lx]` 层号 / `归属 <契约>`，自动对照实际物理行数与 `contracts/*/contract.json` 进行校验，彻底消除「代码改了、头注滞后」的腐化循环。
2. **导航评测持续扩容与棘轮维护**：随后续 P1/P2 模块拆分产生新提交，定期重跑 `node tools/cockpit-nav-eval.mjs --only grep,fts,locate --k 10` 更新基线，并扩充 `tests/cockpit-nav-eval/hidden-deps.json` 覆盖 DSH 宿主路由与门禁适配器场景。
3. **契约级联重构与 LSP 引用升级观察**：待 P1 完成 `verdict-core` 拆分后，复核各契约 `160k` 容量水位（目标均 `<= 60%`）；长期关注 `codebase-memory-mcp` 新版本是否提供精确静态引用边，以期按 ADR `2026-11-27-02` 翻案条件评估简化 `cbm-edge-trust.mjs`。
