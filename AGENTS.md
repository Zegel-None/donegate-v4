# AGENTS.md · 协同、三步聚焦图谱冷启动、局部切片与守门规范

本仓（`q862877400-ux/donegate-v4`）为 **DoneGate（完结门）** 私有研发母仓。任何零记忆或新开窗口的 AI 编码代理接入本仓时，**必须首先遵守第 0 节「1 个开源图谱底座缩圈 + 极薄契约/ADR 路径关联 + 最后一步按行直读源码」三步规程，严禁一进仓就盲目通读全仓源码或全仓盲 `grep`**。

## 0. 开工第一铁律：三步聚焦寻路 · 子代理密封胶囊局部施工

### A. 新接手主控（Lead Agent）与探索代理三步聚焦规程
1. **第一步 · 开源图谱全景与多跳缩圈（`codebase-memory-mcp` MIT 单底座挑大梁）**：
   先跑 `brief` 掌握与前端画布 1:1 同构的五大业务域（`01`–`05`）、8 张契约 Tarjan 拓扑合入序、Kneedle 承重接口与实时阈值，再按信息气味做**单进程多目标批量下钻**（避免并发拉起大量子进程）：
   ```bash
   node runner/donegate.mjs brief
   # Zoom-1：支持单条命令一次展开多个业务域，或并列拉取规则/单测/缺口真源字典
   node runner/donegate.mjs zoom 01 02 03 04 05
   node runner/donegate.mjs zoom rules tests gaps
   # Zoom-2 / CBM 图谱追踪：支持并列传入多个文件路径或函数/变量符号名，获取精确 [L起-L止] 行号、双向 2-Hop 调用链与路由
   node runner/donegate.mjs zoom <文件路径或函数符号名1> [更多文件或符号...]
   # 跨文件波及面雷达：输出完整无截断的直连单测、1-Hop 生产模块覆盖单测、波及模块与 ADR 预警
   node runner/donegate.mjs impact <目标文件、导出符号、HTTP 路由、DOM ID 或配置文件名>
   ```
2. **第二步 · 极薄契约/ADR 路径关联（核清写权限围挡与历史红线）**：
   查看目标契约的 `scope[]`、冻结判据命令、双向互引拆单先后序，以及挂载在目标域/契约/文件路径上的五段式架构决策记录（ADR）：
   ```bash
   node runner/donegate.mjs zoom <契约ID> [更多契约ID...] [--stubs]
   node runner/donegate.mjs zoom <域编号|契约ID|文件路径|all> --decisions [--full <编号关键词>]
   ```
3. **第三步 · 最后一步按行直读真实源码（锁准 2~5 个目标文件后必验真源）**：
   图谱与结构大纲只负责导航缩圈和契约排雷；**一旦锁定具体目标文件与 `[L起-L止]` 行号区间，最后一步必须按行直读目标源码片段**（严禁靠大纲盲猜匿名回调、细微路由方法守卫或分支逻辑）：
   ```bash
   # 支持按「文件:起始行-结束行」或直接按「函数/变量符号名」精确直读带契约/ADR 横幅的编号源码：
   node runner/donegate.mjs zoom <文件路径[:起始行-结束行] | 函数符号名> --source
   ```

### B. 后台工兵子代理（Worker Subagent）五步微门禁闭环
1. **第零步工作树健康熔断预检（后台子代理必跑，耗时 `< 20ms`）**：
   主控必须显式基于干净 `main` 创建隔离工作树并签发租约（`git worktree add <wtDir> -b <branch> main && node runner/donegate.mjs preflight --stamp-lease --root <wtDir>`）；子代理开工第一条命令固定执行：
   ```bash
   node runner/donegate.mjs preflight
   ```
   若返回退出码 `78`（`WORKTREE_EXPIRED`（若工作树目录已空或报 `MODULE_NOT_FOUND` 亦等同于退出码 `78`） / `BRANCH_MISMATCH`），**必须第 1 秒立即停止一切工具调用并向总控回报 `WORKTREE_EXPIRED` 请求重派，严禁自行扫描宿主机系统目录或尝试重建仓库**。
2. **第一步跨文件锚点与 CBM 图谱影响面预检（无截断 1-Hop 单测推导）**：
   ```bash
   node runner/donegate.mjs impact <目标文件、导出符号、HTTP 路由、DOM ID 或配置文件名>
   ```
3. **第二步按卡生成 L2 密封施工胶囊（跨多卡需求须按上游底座/后端门面先行顺序串行拆单）**：
   ```bash
   node runner/donegate.mjs slice <nodeId> [--focus <file或@subpack>] [--lexical <词法词>]
   ```
   读取 `.donegate/capsules/<nodeId>.capsule.md` 并对锁定区间按需执行 `zoom <文件:起-止> --source` 核实细节（单卡容量 `>= 80%` 高水位时自动附带 Louvain 子契约切分建议）。
4. **第三步合法拆分子模块 + 每改完单文件跑 100ms 级 `lint-edit` 即时微门禁**：
   - **允许合法新建伴生子模块**：当显式 `scope` 文件（如 `runner/atlas/foo.mjs`）变重时，可直接拆入同名伴生目录（`runner/atlas/foo/*.mjs`）——自动继承契约归属且保持门面 `stubHash` 零漂移。
   - **单文件即时反馈护栏**：每改完 1 个文件立即执行 `node runner/donegate.mjs lint-edit <文件路径>`，100ms 内一次性校验语法、认知复杂度（`<= 25`）、`C4g` 压行、`M6` 行数硬顶、术语违禁词、新增 `decisions/*.md` 五段结构及内联浏览器脚本 `WB_*_FNS` 漏挂。
5. **第四步跑单卡四重微门禁并交回 500-Token 回执**：
   ```bash
   node runner/donegate.mjs check-node <nodeId> [--allow-dirty] [--allow-cross-scope] [--base <ref>] --receipt
   ```
   顺带修改 `SHARED_GOVERNANCE_GLOBS` 或根级台账时显式加 `--allow-cross-scope`（自动记入 `.receipt.json` 的 `crossScopeFiles[]` 供主控审计）。

## 1. 双仓分工与同步

- **GitHub 唯一同步**：禁走云盘压缩包或自建中转网页。
- **母仓 `q862877400-ux/donegate-v4`（`main`）**：保存完整源码、规格、调研、8 张细粒度契约、运行期五段式 ADR 决策记录（`decisions/`，实时篇数见 `donegate brief`）与测试，禁常驻非 `main` 分支。
- **公开仓 `q862877400-ux/DoneGate`（`main`）**：由 `node skill/build-public.mjs` 脱敏构建（内置 `--dry-check` 自动校验单测全同步、产物 ESM 零断链与零私有目录裸断言），禁混入 `设计/`、`参考/`、`decisions/`、`tools/` 等内部研发文档。

## 2. 角色权限

1. **AI Studio / 外部协作者**：禁直推 `main`，禁引入 Vite/React/Next 脚手架破坏零依赖结构；改动走短分支 PR 或 Issue，合入后删临时分支。
2. **本地 DeepSeek Harness（Win11 验收端）**：报障提 Issue（含系统/Node 版本、复现命令、报错栈、文件行号）；带修复须先跑绿第 4 节门禁再提短分支 PR。
3. **Gemini 网页版（主程守门端）**：唯一合入 `main` 与发布人，负责审合 PR/Issue、跑绿真机门禁并同步构建公开仓。

## 3. 四维结构化工程门禁（预提交钩子强拦）

- **目标环境**：绑定 **DeepSeek Harness (`dsh web`)** `dsh-doc` 规范；主力适配 **Windows (`win32`)**，路径统一走 `node:path` / `win32`，禁硬编码盘符或个人目录。
- **四维结构化预算（`thresholds.json` + `skill/check-commit-hygiene.mjs`）**：
  1. **测试与数据豁免**：`tests/**`、`*-fixtures.mjs` 与声明式 JSON/Markdown 免计生产代码行数与生产文件配额，净增生产代码 `>= 80` 行无单测触发 `C1t` 提示。
  2. **双水位生产规模**：单次提交净增生产代码 `<= 250` 行绿灯直通、`251–450` 行弹性软预警放行、`> 450` 行硬熔断（原始硬顶 `900` 行）。
  3. **文件散度与体积控制**：单次提交改动生产源码文件 `<= 6` 个、含测试总代码文件 `<= 10` 个；具体适配器 `<= 90` 行且委托 `skill/adapters/_shared.mjs`（`runAdapter`）；`runner/core/` 子模块 `<= 350` 行；ESM 单文件有效代码 `600` 行预警 / `850` 行上限（物理硬顶 `1200` 行），禁 `-[a-z].mjs` 机械切片。
  4. **认知复杂度与反压行（`--audit-repo`）**：单函数词法认知复杂度 `<= 15` 绿灯、`> 25` 硬拦截；严禁单行挤压多语句或多重嵌套三元表达式钻空子（`C4g`）。
- **防伪铁律**：禁 `.skip/.only/.todo`、禁删断言凑绿、禁 `TODO/FIXME`、禁空 `catch {}`；`decisions/` 只增不改且必齐五段（`INV-13`）；新增源码须归入活跃契约 `scope[]`（或同名伴生子模块目录）。

## 4. 合入前必过全仓总门禁（退出码全 `0`）

```bash
node skill/check-escapes.mjs --self-check --project .
node skill/build-public.mjs --dry-check
node skill/check-commit-hygiene.mjs --audit-repo
node skill/install-hooks.mjs --red-self-test
npm test
node runner/self-test.mjs
node runner/dsh-fixtures.mjs
node runner/atlas-fixtures.mjs
```

## 5. 外部工具接入与共享依赖池

- **先读扩展工坊**：接入外部开源项目或编写预置工作流前，可运行 `node runner/donegate.mjs zoom rules` 查阅实时脚手架协议，并读 `donegate-forge/SKILL.md`、`donegate-forge/references/卡-普适提取与卡片封装.md` 与 `workflows/README.md`。
- **声明式扩展**：用 `node skill/new-adapter.mjs <tool> --archetype <形态> --card-json` 生成薄适配器与 `bricks/<tool>/capabilities.json`；预置工作流写入 `workflows/<id>.workflow.json`，免改前端代码。
- **跨工作流共享池**：禁把外部项目源码、二进制或虚拟环境提交入库；在 `deps[]` 或 `install` 声明版本与安装命令，点击工作台「补齐」即统一装入 `workflows/.deps/_shared/`（含 `.bin/`、`dists/` 及独立 `npm-cells/<id>/` 工具舱，如 `codebase-memory-mcp` 可选置于 `_shared/.bin/` 或系统 `PATH`）供所有模块与工作流复用。
