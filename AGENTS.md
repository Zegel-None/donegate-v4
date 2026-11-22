# AGENTS.md · 协同与守门规范

本仓（`q862877400-ux/donegate-v4`）为 **DoneGate（完结门）** 私有研发母仓。所有接入的 AI 工具读写代码前须遵守以下条款。

## 1. 双仓分工与同步

- **GitHub 唯一同步**：禁走云盘压缩包或自建中转网页。
- **母仓 `q862877400-ux/donegate-v4`（`main`）**：保存完整源码、规格、调研、契约与测试，禁常驻非 `main` 分支。
- **公开仓 `q862877400-ux/DoneGate`（`main`）**：仅由 `node skill/build-public.mjs` 脱敏构建，禁混入 `设计/`、`参考/`、`decisions/`、`tools/` 等研发文档。

## 2. 角色权限

1. **AI Studio / 外部协作者**：禁直推 `main`，禁引入 Vite/React/Next 脚手架破坏零依赖结构；改动走短分支 PR 或 Issue，合入后删临时分支。
2. **本地 DeepSeek Harness（Win11 验收端）**：报障提 Issue（含系统/Node 版本、复现命令、报错栈、文件行号）；带修复须先跑绿第 4 节门禁再提短分支 PR。
3. **Gemini 网页版（主程守门端）**：唯一合入 `main` 与发布人，负责审合 PR/Issue、跑绿真机门禁并同步构建公开仓。

## 3. 工程红线（预提交钩子强拦）

- **目标环境**：绑定 **DeepSeek Harness (`dsh web`)** `dsh-doc` 规范；主力适配 **Windows (`win32`)**，路径统一走 `node:path` / `win32`，禁硬编码盘符或个人目录。
- **体积与结构预算**：遵循 `thresholds.json`——具体适配器 `<= 90` 行且委托 `skill/adapters/_shared.mjs`（`runAdapter`）；`runner/core/` 子模块 `<= 350` 行；ESM 单文件有效代码 `600` 行预警 / `850` 行上限、单函数 `160` 行预警，禁 `-[a-z].mjs` 机械切片。
- **防伪铁律**：禁 `.skip/.only/.todo`、禁 `TODO/FIXME`、禁空 `catch {}`；`decisions/` 只增不改（`INV-13`）；新增源码须归入活跃契约 `scope[]`。

## 4. 提交前必过门禁（退出码全 `0`）

```bash
node skill/check-escapes.mjs --self-check --project .
node skill/install-hooks.mjs --red-self-test
npm test
node runner/self-test.mjs
node runner/dsh-fixtures.mjs
node runner/atlas-fixtures.mjs
```

## 5. 外部工具接入与共享依赖池

- **先读扩展工坊**：接入外部开源项目或编写预置开发流前，先读 `donegate-forge/SKILL.md`、`donegate-forge/references/卡-普适提取与卡片封装.md` 与 `workflows/README.md`。
- **声明式扩展**：用 `node skill/new-adapter.mjs <tool> --archetype <形态> --card-json` 生成薄适配器与 `bricks/<tool>/capabilities.json`；预置开发流写入 `workflows/<id>.workflow.json`，免改前端代码。
- **跨开发流共享池**：禁把外部项目源码、二进制或虚拟环境提交入库；在 `deps[]` 或 `install` 声明版本与安装命令，点击工作台「补齐」即统一装入 `workflows/.deps/_shared/` 供所有预置宏与节点派生开发流复用。
