# AGENTS.md · 协同、三步聚焦图谱冷启动与自举武器即用规范

本仓（`Zegel-None/donegate-v4`）为 **DoneGate（完结门）** 私有研发母仓。零记忆 AI 编码代理接入时，**先执行第 0 节三步聚焦与自举武器规程，禁盲翻全仓源码或手搓底层脚本**。

## 0. 三步聚焦寻路 · 自举武器一行即用 · 子代理胶囊闭环

### A. 主控代理三步聚焦（`locate` 任务定位 → `zoom --skeleton` 骨架下钻 → `zoom --source` 末步验真）
```bash
node runner/donegate.mjs locate "<任务描述>" [--budget 4000] [--k 15]
node runner/donegate.mjs brief [--budget 4000]
node runner/donegate.mjs zoom <01..05|rules|tests|gaps>
node runner/donegate.mjs zoom <域|契约|路径|all> --decisions [--full <编号>]
node runner/donegate.mjs impact <文件|符号|路由|DOM-ID|目录> [--budget 4000]
node runner/donegate.mjs zoom <文件|符号1> [更多目标...] --skeleton [--budget 4000]
node runner/donegate.mjs zoom <文件[:起-止]|符号名> --source
```

### B. 八批次自举增效武器库（免摸索一行即抄即用）
1. **免 Shell 转义四级容错编辑（支持单文件或 `patches[]` 多文件原子批改 + 自动跑 `lint-edit` + 阻断省略占位）**：
   ```bash
   node runner/donegate.mjs patch-edit --spec - << 'EOF'
   {"patches":[{"file":"path/a.mjs","oldText":"旧片段","newText":"新片段"}]}
   EOF
   ```
2. **五条官方默认治理流与防假绿深测**：`node runner/donegate.mjs flow run <dg-on-edit|dg-pre-commit|dg-on-check|dg-deep-verify>`；变异与捕获测试：`node runner/donegate.mjs teeth <契约ID> <判据ID> --tier ACH`、`node runner/donegate.mjs catch <契约ID> --focus-hint`。
3. **读时验活项目记忆与热纠偏**：经验记入 `.donegate/memory/*.md`（YAML 头 `category: architecture|pitfall|convention|recipe` + `scopes: [...]`，`slice` 时自动校验 `file:L起-L止` 存活后挂载）；运行期纠偏追加至 `.donegate/STEER.md`（保 1M 静态前缀 KV 缓存）。

### C. 后台工兵子代理五步闭环
1. **工作树熔断预检**：主控基于干净 `main` 建隔离树并签租约（`git worktree add <wtDir> -b <branch> main && node runner/donegate.mjs preflight --stamp-lease --root <wtDir>`）；子代理首命令跑 `node runner/donegate.mjs preflight`，退 `78` 第 1 秒停机回报 `WORKTREE_EXPIRED`。
2. **波及与胶囊加载**：`node runner/donegate.mjs impact <目标>` → `node runner/donegate.mjs slice <nodeId> [--focus <file|@subpack>]`（只读 `.donegate/capsules/<nodeId>.capsule.md`）。
3. **伴生拆分与微门禁收口**：显式 `scope` 文件 `foo.mjs` 过重时拆入同名伴生目录 `foo/*.mjs`；用 `patch-edit --spec -` 改码后执行 `node runner/donegate.mjs check-node <nodeId> [--allow-dirty] [--allow-cross-scope] --receipt`。

## 1. 双仓分工与六大跨文件联动防撞表（改前必核，零返工）

- **GitHub 唯一同步**：母仓 `Zegel-None/donegate-v4`（`main`）存完整源码、规格、调研、契约、`functions/`、`decisions/` 与测试；公开仓 `Zegel-None/DoneGate`（`main`）由 `node skill/build-public.mjs` 单向脱敏构建。
- **六大跨文件联动同步铁律（同批一步到位，防撞预提交门禁）**：
  1. **新增单测登记**：新建 `tests/*.test.mjs` 必加入 `skill/build-public.mjs` 的 `PUBLIC_PAYLOAD`（或顶部标 `// @dg-private-only`），且访问私有目录 `contracts/functions/参考/设计/decisions/tools` 必套 `existsSync` 守卫。
  2. **公开源码头脱敏**：`runner/` 与 `skill/` 下 `.mjs` 文件顶部连续 `//` 注释禁写 `设计/`、`参考/`、`adr/00X` 等私有代号。
  3. **新源码契约认领**：新建生产 `.mjs` 必归入活跃 `contracts/<id>/contract.json` 的 `scope[]`（或已登记文件的 `<stem>/*.mjs` 伴生目录），防被当野文件隔离。
  4. **功能总览自动重算**：改动 `runner/donegate.mjs` 帮助文本、契约/决策条数或公共库导出符号后，必跑 `node skill/gen-feature-overview.mjs` 更新 `docs/功能总览.md`。
  5. **交接单净仓读数对齐**：增删契约、判据、`functions/*.json` 或自检套件后，同步 `HANDOFF.md` 净仓 `status/gaps/--self-check` 期望数字（`H1/H3`）。
  6. **调研计数与断言不减锁**：增删 `参考/` 文件必同步 `docs/dist-README.md` 的 `塞 N 个调研文件`；删减单测断言数必同批新增五段式 `decisions/YYYY-MM-DD-NN-*.md`（带 `INTENT` 与 `CONSTRAINTS` 12 位哈希）。

## 2. 四维工程预算与合入前总门禁（退出码全 `0`）

- **四维预算（`thresholds.json`）**：`tests/**`、`*-fixtures.mjs` 与 `.json/.md` 免计生产代码配额；单次提交净增生产代码 `<= 250` 绿灯 / `<= 450` 硬顶（原始 `900`）；生产文件 `<= 6`、代码总文件 `<= 10`；`runner/core/` 子模块 `<= 350` 行、具体适配器 `<= 90` 行委托 `_shared.mjs`；单函数认知复杂度 `<= 15` 绿灯 / `> 25` 硬拦；根 `AGENTS.md` `<= 130 行 / <= 8 KB`；禁 `.skip/.only/.todo`、禁 `TODO/FIXME`、禁空 `catch {}`。
- **开源项目即插即用与工作流组装（先读内置技能 `donegate-forge/SKILL.md`）**：给项目适配开源工具时默认跑 `node skill/new-adapter.mjs <tool> --archetype <形态> --local-plugin --root .` 生成 `workflows/bricks/<tool>/` 自包含插件（`ctx.readSlotFiles` 接上游连线产物、`observables[].assert` 声明红绿判据，免改内核），跑过 `verify-plugin.mjs` 后在 `.workflow.json` 用 `tpl-adp-<tool>` 串联；外部运行时统一装入 `workflows/.deps/_shared/`，禁入 Git。

```bash
node skill/check-doc-budgets.mjs --red-self-test
node skill/check-escapes.mjs --self-check --project .
node skill/build-public.mjs --dry-check
node skill/check-commit-hygiene.mjs --audit-repo
npm test && node runner/self-test.mjs && node runner/dsh-fixtures.mjs && node runner/atlas-fixtures.mjs
```
