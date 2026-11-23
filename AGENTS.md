# AGENTS.md · 协同、局部切片与守门规范

本仓（`q862877400-ux/donegate-v4`）为 **DoneGate（完结门）** 私有研发母仓。任何零记忆或新开窗口的 AI 编码代理接入本仓时，**必须首先遵守第 0 节局部切片开机流程，严禁一进仓就通读全仓源码**。

## 0. 开工第一铁律：禁扫全仓，强制走三级渐进路由与密封切片

1. **第一步只读 L0 全局路由表（约 540 Tokens，省 99.9% 上下文）**：
   进仓第一条命令固定运行：
   ```bash
   node runner/donegate.mjs slice --router-only
   ```
   阅读生成的 `.donegate/ROUTER.md`，根据 7 张细粒度契约卡的职责、`scope[]` 管辖路径与上下游 1-Hop 拓扑锁定本次要改的目标卡片 ID，**禁止全仓 grep 或逐目录遍历无关源码**。
2. **第二步按卡生成 L2 密封施工胶囊（默认 1M×40% = 400,000 Tokens 五段配额）**：
   ```bash
   node runner/donegate.mjs slice <nodeId> [--focus <file或@subpack>] [--lexical <词法词>]
   # 收到含 DG-TARGET 引用胶囊时，直接按 uiOwner / sliceCmd 聚焦切片；128k 小窗口按比例缩放：
   node runner/donegate.mjs slice <nodeId> --context-window 128000 --utilization 0.4
   ```
   仅读取 `.donegate/capsules/<nodeId>.capsule.md`（内含本卡 0-Hop 全量源码与关联单测 `160k` + 上下游直连节点含 JSDoc 的只读 `.stub.d.ts` 接口存根 `48k`；2-Hop 以外无关节点已物理屏蔽）。
3. **第三步遵守门面边界并跑单卡四重微门禁**：
   - 跨模块调用必须经由目标目录的 `index.mjs` 或 `contract.mjs` 桶文件门面，严禁私引邻居内部实现文件。
   - 局部编码调试期无需反复跑全仓重门禁，直接运行毫秒/秒级单卡微门禁：
     ```bash
     node runner/donegate.mjs check-node <nodeId> [--allow-dirty] [--allow-cross-scope] [--base <ref>] --receipt
     ```
     该命令会自动拦截：① 越界修改非本卡 `scope` 文件、② 私改已冻结导出签名、③ 绕过邻居门面私引内部实现、④ 未声明 `dependsOn` 的跨卡红线依赖。
4. **第四步多卡并行子代理阅后即焚（按需启用）**：
   - 单卡任务直接由当前主会话按胶囊改完即可；
   - 跨越 2 张及以上独立卡片的任务，总控主会话保持轻薄，在独立 `git worktree` 中为每张卡派发后台子代理（模板见 `skill/03-子代理派工模板.md`）；子代理跑绿 `check-node --receipt` 后**仅向总控交回 500 Tokens 以内的 JSON 结构化回执**，随即销毁子会话上下文。

## 1. 双仓分工与同步

- **GitHub 唯一同步**：禁走云盘压缩包或自建中转网页。
- **母仓 `q862877400-ux/donegate-v4`（`main`）**：保存完整源码、规格、调研、7 张细粒度契约与测试，禁常驻非 `main` 分支。
- **公开仓 `q862877400-ux/DoneGate`（`main`）**：仅由 `node skill/build-public.mjs` 脱敏构建（同步生成公开版 `AGENTS.md` 与 `README.md`），禁混入 `设计/`、`参考/`、`decisions/`、`tools/` 等内部研发文档。

## 2. 角色权限

1. **AI Studio / 外部协作者**：禁直推 `main`，禁引入 Vite/React/Next 脚手架破坏零依赖结构；改动走短分支 PR 或 Issue，合入后删临时分支。
2. **本地 DeepSeek Harness（Win11 验收端）**：报障提 Issue（含系统/Node 版本、复现命令、报错栈、文件行号）；带修复须先跑绿第 4 节门禁再提短分支 PR。
3. **Gemini 网页版（主程守门端）**：唯一合入 `main` 与发布人，负责审合 PR/Issue、跑绿真机门禁并同步构建公开仓。

## 3. 四维结构化工程门禁（预提交钩子强拦）

- **目标环境**：绑定 **DeepSeek Harness (`dsh web`)** `dsh-doc` 规范；主力适配 **Windows (`win32`)**，路径统一走 `node:path` / `win32`，禁硬编码盘符或个人目录。
- **四维结构化预算（`thresholds.json` + `skill/check-commit-hygiene.mjs`）**：
  1. **测试与数据豁免**：`tests/**`、`*-fixtures.mjs` 与声明式 JSON 免计生产代码行数与生产文件配额，鼓励功能改动同批提交关联单测。
  2. **双水位生产规模**：单次提交净增生产代码 `<= 250` 行绿灯直通、`251–450` 行弹性软预警放行、`> 450` 行硬熔断（重定位拆分复用自动抵扣，原始硬顶 `900` 行）。
  3. **文件散度控制**：单次提交改动生产源码文件 `<= 6` 个、含测试总代码文件 `<= 10` 个；具体适配器 `<= 90` 行且委托 `skill/adapters/_shared.mjs`（`runAdapter`）；`runner/core/` 子模块 `<= 350` 行；ESM 单文件有效代码 `600` 行预警 / `850` 行上限，禁 `-[a-z].mjs` 机械切片。
  4. **认知复杂度与反压行（`--audit-repo`）**：单函数词法认知复杂度 `<= 15` 预警、`> 25` 硬拦截；严禁单行挤压 `>= 4` 条语句或 `>= 4` 重三元表达式钻空子（`C4g`）。
- **防伪铁律**：禁 `.skip/.only/.todo`、禁删断言凑绿、禁 `TODO/FIXME`、禁空 `catch {}`；`decisions/` 只增不改（`INV-13`）；新增源码须归入活跃契约 `scope[]`。

## 4. 合入前必过全仓总门禁（退出码全 `0`）

局部卡片全部收口后、正式提交合入 `main` 前，执行一次全仓总门禁兜底：

```bash
node skill/check-escapes.mjs --self-check --project .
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
- **跨工作流共享池**：禁把外部项目源码、二进制或虚拟环境提交入库；在 `deps[]` 或 `install` 声明版本与安装命令，点击工作台「补齐」即统一装入 `workflows/.deps/_shared/` 供所有预置工作流与节点派生工作流复用。
