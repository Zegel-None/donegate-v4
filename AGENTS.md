# AGENTS.md · 协同、三步聚焦图谱冷启动与守门规范

本仓（`Zegel-None/donegate-v4`）为 **DoneGate（完结门）** 私有研发母仓。零记忆 AI 编码代理接入时，**先执行第 0 节三步聚焦规程，禁盲翻全仓源码或全仓盲 `grep`**。

## 0. 三步聚焦寻路 · 子代理密封胶囊闭环

### A. 主控代理三步聚焦（`locate` 任务定位 → `zoom --skeleton` 骨架下钻 → `zoom --source` 末步验真）
1. **任务定位与图谱缩圈（`locate` 优先，禁盲翻全仓；可配 `brief` / `zoom` / `impact` / `--decisions`）**：
   ```bash
   node runner/donegate.mjs locate "<任务描述>" [--budget 4000] [--k 15]
   node runner/donegate.mjs brief [--budget 4000]
   node runner/donegate.mjs zoom 01 02 03 04 05
   node runner/donegate.mjs zoom rules tests gaps
   node runner/donegate.mjs zoom <域|契约|路径|all> --decisions [--full <编号>]
   node runner/donegate.mjs impact <文件|符号|路由|DOM-ID|目录> [--budget 4000]
   ```
2. **骨架视图下钻与契约挂载（Agentless 骨架压缩约 85%，支持多目标并列传入）**：
   ```bash
   node runner/donegate.mjs zoom <文件|符号1> [更多目标...] --skeleton [--budget 4000]
   node runner/donegate.mjs zoom <契约ID> [--stubs]
   ```
3. **末步按行直读真实源码（锁准 2~5 目标后必验真源；MCP 宿主可用 `node runner/donegate.mjs mcp`）**：
   ```bash
   node runner/donegate.mjs zoom <文件[:起-止]|符号名> --source
   ```

### B. 后台工兵子代理五步闭环
1. **工作树熔断预检（`< 20ms`）**：主控须基于干净 `main` 建隔离树并签租约（`git worktree add <wtDir> -b <branch> main && node runner/donegate.mjs preflight --stamp-lease --root <wtDir>`）；子代理首命令运行 `node runner/donegate.mjs preflight`，遇退出码 `78`（或空目录 `MODULE_NOT_FOUND`）第 1 秒停机回报 `WORKTREE_EXPIRED`。
2. **影响面预检**：`node runner/donegate.mjs impact <目标>`（无截断 1-Hop 单测推导）。
3. **L2 密封胶囊**：`node runner/donegate.mjs slice <nodeId> [--focus <file|@subpack>]`，读 `.donegate/capsules/<nodeId>.capsule.md` 并按需 `--source` 验真。
4. **合法拆分 + `lint-edit` 微门禁**：显式 `scope` 文件 `foo.mjs` 过重时拆入同名伴生目录 `foo/*.mjs`（自动继承归属、门面 `stubHash` 零漂移）；每改完 1 文件立即跑 `node runner/donegate.mjs lint-edit <file>`（含修复配方）。
5. **单卡四重微门禁**：`node runner/donegate.mjs check-node <nodeId> [--allow-dirty] [--allow-cross-scope] [--base <ref>] --receipt`。

## 1. 双仓分工与角色权限

- **GitHub 唯一同步**：母仓 `Zegel-None/donegate-v4`（`main`）存完整源码、规格、调研、契约、`decisions/` 与测试，禁常驻非 `main` 分支；公开仓 `Zegel-None/DoneGate`（`main`）由 `node skill/build-public.mjs` 单向脱敏构建，禁混入 `设计/`、`参考/`、`decisions/`、`tools/`。
- **角色分工**：外部协作者禁直推 `main` 且禁引 Vite/React/Next 破坏零依赖内核；本地 DSH 验收端报障附环境/复现命令/栈；主程守门端验收全绿后合入 `main` 并同步公开仓。

## 2. 四维工程门禁（预提交钩子强拦）

- **目标环境**：绑定 DeepSeek Harness (`dsh web`) `dsh-doc` 规范，主力适配 Windows (`win32`)，路径走 `node:path`，禁硬编码盘符或个人目录。
- **四维预算（`thresholds.json`）**：
  1. `tests/**`、`*-fixtures.mjs` 与声明式 JSON/MD 免计生产行与文件配额（净增生产 ≥ 80 行无单测提示 `C1t`）。
  2. 单次提交净增生产代码 `<= 250` 绿灯、`251–450` 软预警、`> 450` 硬拦（原始硬顶 `900`）。
  3. 生产文件 `<= 6`、含测试总文件 `<= 10`；适配器 `<= 90` 行委托 `_shared.mjs`；`runner/core/` 子模块 `<= 350` 行；单文件有效行 `600/850`（硬顶 `1200`），禁 `-[a-z].mjs` 机械切片。
  4. 单函数认知复杂度 `<= 15` 绿灯 / `> 25` 硬拦，禁 `C4g` 压行。
- **防伪与文档预算铁律**：禁 `.skip/.only/.todo`、禁删断言凑绿、禁 `TODO/FIXME`、禁空 `catch {}`；`decisions/` 只增不改且齐五段（`INV-13`）；根 `AGENTS.md` 严守 `<= 130 行 / <= 8 KB`（`check-doc-budgets.mjs`）。

## 3. 合入前必过全仓总门禁（退出码全 `0`）

```bash
node skill/check-doc-budgets.mjs --red-self-test
node skill/check-escapes.mjs --self-check --project .
node skill/build-public.mjs --dry-check
node skill/check-commit-hygiene.mjs --audit-repo
node skill/install-hooks.mjs --red-self-test
npm test && node runner/self-test.mjs && node runner/dsh-fixtures.mjs && node runner/atlas-fixtures.mjs
```

## 4. 外部工具接入与共享依赖池

- 接入新工具先查 `donegate zoom rules`、`donegate-forge/SKILL.md` 与 `workflows/README.md`；用 `node skill/new-adapter.mjs <tool> --archetype <形态> --card-json` 生成薄适配器与 `bricks/<tool>/capabilities.json`。
- 禁把外部源码、二进制或虚拟环境提交入库；统一按需装入 `workflows/.deps/_shared/`（`.bin/`、`dists/`、`npm-cells/<id>/`、`venv/`），可选图谱二进制 `codebase-memory-mcp` 放 `_shared/.bin/` 或 `PATH`。
