# AGENTS.md · 协同、局部切片与守门规范

本仓（`q862877400-ux/donegate-v4`）为 **DoneGate（完结门）** 私有研发母仓。任何零记忆或新开窗口的 AI 编码代理接入本仓时，**必须首先遵守第 0 节局部切片与即时微门禁流程，严禁一进仓就通读全仓源码**。

## 0. 开工第一铁律：启动熔断预检 · 三级渐进切片 · 改完一文件即刻微检

1. **第零步工作树健康熔断预检（后台子代理必跑，耗时 < 20ms）**：
   子代理在预分配工作树开工的第一条命令固定执行：
   ```bash
   node runner/donegate.mjs preflight
   ```
   若返回退出码 `78`（`WORKTREE_EXPIRED` / `BRANCH_MISMATCH`），说明临时工作树因容器休眠或主控回收已失效——**必须第 1 秒立即停止一切工具调用并向总控回报 `WORKTREE_EXPIRED` 请求重派，严禁自行扫描宿主机系统目录或尝试重建仓库**。
2. **第一步只读 L0 全局路由表（约 540 Tokens，省 99.9% 上下文）**：
   ```bash
   node runner/donegate.mjs slice --router-only
   ```
   阅读生成的 `.donegate/ROUTER.md`，根据 8 张细粒度契约卡的职责、`scope[]` 管辖路径与上下游 1-Hop 拓扑锁定目标卡片 ID，**禁止全仓盲搜无关源码**。
3. **第二步按卡生成 L2 密封施工胶囊 + 动工前查跨卡锚点影响面**：
   ```bash
   node runner/donegate.mjs slice <nodeId> [--focus <file或@subpack>] [--lexical <词法词>]
   # 若准备改动 DOM ID、data-* 属性、HTTP 路由或公共导出符号，先跑毫秒级影响面雷达预检波及单测：
   node runner/donegate.mjs impact <目标文件或锚点名>
   ```
   仅读取 `.donegate/capsules/<nodeId>.capsule.md`（当单卡容量达 `>= 80%` 高水位时，胶囊会自动附带基于 Louvain 模块度的子契约切分建议）。
4. **第三步合法拆分子模块 + 每改完单文件跑 100ms 级 `lint-edit` 即时微门禁**：
   - **允许合法新建伴生子模块**：当显式 `scope` 文件（如 `runner/atlas/foo.mjs`）逻辑变重时，可直接拆分为同名伴生子模块目录（`runner/atlas/foo/*.mjs`）——契约作用域与提交门禁会自动认领且保持门面 `stubHash` 零漂移，无需硬塞同文件机械前缀函数。
   - **单文件即时反馈护栏（告别写完一批再返工）**：每改完 1 个文件立即执行：
     ```bash
     node runner/donegate.mjs lint-edit <刚修改的文件路径>
     ```
     100ms 内一次性校验语法、函数级认知复杂度（`<= 25`）、`C4g` 压行/嵌套三元、`M6` 行数硬顶、术语违禁词及内联浏览器脚本 `WB_*_FNS` 漏挂载。
   - **派生台账免手刷**：`symbols-baseline.json` 对行号位移与局部闭包免疫，`docs/功能总览.md` 已剔除易变物理行数，子代理纯代码重构无需手动刷新全局台账。
5. **第四步跑单卡四重微门禁并交回 500-Token 回执**：
   ```bash
   node runner/donegate.mjs check-node <nodeId> [--allow-dirty] [--allow-cross-scope] [--base <ref>] --receipt
   ```
   退出码为 `0` 后，子代理仅向总控交回 **500 Tokens 以内的 JSON 结构化回执**，随即销毁子会话上下文。

## 1. 双仓分工与同步

- **GitHub 唯一同步**：禁走云盘压缩包或自建中转网页。
- **母仓 `q862877400-ux/donegate-v4`（`main`）**：保存完整源码、规格、调研、8 张细粒度契约与测试，禁常驻非 `main` 分支。
- **公开仓 `q862877400-ux/DoneGate`（`main`）**：由 `node skill/build-public.mjs` 脱敏构建（内置 `--dry-check` 自动校验单测全同步、产物 ESM 零断链与零私有目录裸断言），禁混入 `设计/`、`参考/`、`decisions/`、`tools/` 等内部研发文档。

## 2. 角色权限

1. **AI Studio / 外部协作者**：禁直推 `main`，禁引入 Vite/React/Next 脚手架破坏零依赖结构；改动走短分支 PR 或 Issue，合入后删临时分支。
2. **本地 DeepSeek Harness（Win11 验收端）**：报障提 Issue（含系统/Node 版本、复现命令、报错栈、文件行号）；带修复须先跑绿第 4 节门禁再提短分支 PR。
3. **Gemini 网页版（主程守门端）**：唯一合入 `main` 与发布人，负责审合 PR/Issue、跑绿真机门禁并同步构建公开仓。

## 3. 四维结构化工程门禁（预提交钩子强拦）

- **目标环境**：绑定 **DeepSeek Harness (`dsh web`)** `dsh-doc` 规范；主力适配 **Windows (`win32`)**，路径统一走 `node:path` / `win32`，禁硬编码盘符或个人目录。
- **四维结构化预算（`thresholds.json` + `skill/check-commit-hygiene.mjs`）**：
  1. **测试与数据豁免**：`tests/**`、`*-fixtures.mjs` 与声明式 JSON 免计生产代码行数与生产文件配额，鼓励功能改动同批提交关联单测。
  2. **双水位生产规模**：单次提交净增生产代码 `<= 250` 行绿灯直通、`251–450` 行弹性软预警放行、`> 450` 行硬熔断（重定位拆分复用自动抵扣，原始硬顶 `900` 行）。
  3. **文件散度控制**：单次提交改动生产源码文件 `<= 6` 个、含测试总代码文件 `<= 10` 个；具体适配器 `<= 90` 行且委托 `skill/adapters/_shared.mjs`（`runAdapter`）；`runner/core/` 子模块 `<= 350` 行；ESM 单文件有效代码 `600` 行预警 / `850` 行上限，禁 `-[a-z].mjs` 机械切片（支持拆入同名伴生子目录 `foo/*.mjs`）。
  4. **认知复杂度与反压行（`--audit-repo`）**：单函数词法认知复杂度 `<= 15` 预警、`> 25` 硬拦截；严禁单行挤压 `>= 4` 条语句或 `>= 4` 重三元表达式钻空子（`C4g`）。
- **防伪铁律**：禁 `.skip/.only/.todo`、禁删断言凑绿、禁 `TODO/FIXME`、禁空 `catch {}`；`decisions/` 只增不改（`INV-13`）；新增源码须归入活跃契约 `scope[]`（或同名伴生子模块目录）。

## 4. 合入前必过全仓总门禁（退出码全 `0`）

局部卡片全部收口后、正式提交合入 `main` 前，执行一次全仓总门禁兜底：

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

- **先读扩展工坊**：接入外部开源项目或编写预置工作流前，先读 `donegate-forge/SKILL.md`、`donegate-forge/references/卡-普适提取与卡片封装.md` 与 `workflows/README.md`。
- **声明式扩展**：用 `node skill/new-adapter.mjs <tool> --archetype <形态> --card-json` 生成薄适配器与 `bricks/<tool>/capabilities.json`；预置工作流写入 `workflows/<id>.workflow.json`，免改前端代码。
- **跨工作流共享池**：禁把外部项目源码、二进制或虚拟环境提交入库；在 `deps[]` 或 `install` 声明版本与安装命令，点击工作台「补齐」即统一装入 `workflows/.deps/_shared/`（npm CLI 独立装入 `npm-cells/<id>/` 工具舱）供所有工作流复用。
