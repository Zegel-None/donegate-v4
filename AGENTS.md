# AGENTS.md · 三方协同与主分支守门铁律

本仓库（`q862877400-ux/donegate-v4`）是 **DoneGate（完结门）** 的私有研发母仓。任何接入本仓库的 AI 编程工具（Gemini 网页版、Google AI Studio Build 模式、本地 DeepSeek Harness 等）在读取或修改代码前，**必须严格遵守本文件全部条款**。

## 1. 仓库分工与唯一同步渠道

- **GitHub 为唯一同步渠道**：严禁再使用 Google Drive 云盘压缩包同步，严禁自造任何“云盘拉取台 / 部署交接台”网页壳子。
- **双仓隔离**：
  1. **私有研发母仓（`q862877400-ux/donegate-v4`）**：唯一常驻分支为 `main`（严禁恢复或常驻 `deepseek` 分支），保存完整源码、规格、调研、契约与测试。
  2. **公开用户发布仓（`q862877400-ux/DoneGate`）**：唯一常驻分支为 `main`，仅存放由母仓 `publish-public.cmd`（底层 `node skill/build-public.mjs`）一键脱敏瘦身后的纯运行文件，严禁手工往公开仓塞入 `设计/`、`参考/`、`decisions/`、`tools/` 等耗费外部用户 Token 的研发文档。

## 2. 三方协同角色与分支写入权限

1. **Google AI Studio（Build 模式）与外部开发协作者 —— 严禁直推 `main`**
   - **禁止直接向 `main` 分支推送代码**；禁止往仓库根目录塞入 Vite / React / Next.js 脚手架或覆盖现有零依赖模块结构。
   - 新增开发流、适配器或修复缺陷时，一律基于最新 `main` 拉取临时短分支（如 `feat/*`、`fix/*`）提交 **Pull Request** 或提交 **GitHub Issue**，由主程复核跑通门禁合入 `main` 后立即清理临时分支。
2. **本地 DeepSeek Harness（Windows 11 真机验收端）—— 提 Issue 或 PR**
   - **仅反馈缺陷或体验问题**：直接在 GitHub 新建 **Issue**，写清操作系统/Node 版本、精确复现命令、实际报错栈、根因文件行号与期望验收命令。
   - **附带代码修复**：须先在本机跑绿下方第 4 节全部门禁，随后提交临时短分支 **Pull Request**（如 `fix/*`），由主程复核合入 `main` 后立即删除临时分支，保持远端平时只有 `main`。
3. **Gemini 网页版（主程守门端）—— 唯一合入 `main` 与发版人**
   - 负责统一处理 Issue / PR、将公开仓有效修复回迁母仓、在持久盘真机跑通全套门禁后合入 `main`，并运行 `skill/build-public.mjs` 同步更新公开仓 `DoneGate`。

## 3. 架构与工程硬红线（违反即被钩子拦截）

- **生态与系统锁定**：深度绑定 **DeepSeek Harness (`dsh web`) Web UI**（遵循官方创造模式 `dsh-doc` 规范，不做独立桌面客户端）；主力目标系统为 **Windows (`win32`)**，严禁硬编码盘符路径或个人家目录路径（跨平台路径拼接统一走 `node:path` / `win32` 原语）。
- **单步量级与智能有效行数上限**：遵循 `thresholds.json` 与 `check-module-integrity.mjs` / `check-commit-hygiene.mjs` 硬门禁——具体适配器严格 `<= 90` 行并统一委托 `skill/adapters/_shared.mjs`；`runner/core/` 核心子模块 `<= 350` 行（历史基线文件除外）；全仓 JS/ESM 遵循智能有效代码行预算（`600` 行预警 / `850` 有效行硬上限 / 单函数 `160` 行预警），严禁使用 `-[a-z].mjs` 机械字母切碎文件。
- **零空壳与不可篡改账本**：严禁 `.skip` / `.only` / `.todo`、严禁 `TODO` / `FIXME` 占位符、严禁空 `catch {}`；`decisions/` 目录内已有决策记录只许新增、严禁改写（`INV-13`）；新增代码文件必须被活跃契约 `scope[]` 认领。

## 4. 提交或发 PR 前必过门禁（全部退出码须为 `0`）

```bash
node skill/check-escapes.mjs --self-check --project .
node skill/install-hooks.mjs --red-self-test
npm test
node runner/self-test.mjs
node runner/dsh-fixtures.mjs
node runner/atlas-fixtures.mjs
```

## 5. 预置开发流、画布卡片与类 ComfyUI 轻量依赖补齐规范

- **先读内置工坊技能**：接入任何 GitHub 开源项目（含带 UI 工具、生成器、状态机/容器服务、无二进制规则/技能库、多工具覆盖族归并）或编写预置开发流前，**必须先读 `donegate-forge/SKILL.md`、`donegate-forge/references/卡-普适提取与卡片封装.md` 与 `workflows/README.md`**。
- **零前端改码声明卡片与工作流**：用 `node skill/new-adapter.mjs <tool> --archetype <形态> --card-json` 生成薄适配器与 `bricks/<tool>/capabilities.json` 卡片端口配置；预置开发流直接写成 `workflows/<id>.workflow.json`，无需硬改 `runner/atlas/wb-*.mjs` 前端代码。
- **跨连招共享底座池（类 ComfyUI 轻量预置机制）**：预置开发流**严禁将外部 GitHub 项目的源码、体积包或虚拟环境提交进本仓**！只需在 `workflows/<id>.workflow.json` 的 `deps[]` 或 `bricks/<tool>/capabilities.json` 的 `install` 字段写明依赖仓库、版本与安装方式。工作台未就位自动禁跑，点击开发流右侧 **「补齐」** 即优先安装至跨连招共享池 `workflows/.deps/_shared/`（供所有预置宏与节点级 JIT 派生连招零重复复用）。
