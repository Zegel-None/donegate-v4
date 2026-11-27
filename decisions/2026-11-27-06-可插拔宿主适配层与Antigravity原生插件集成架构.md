# 2026-11-27-06 · 可插拔 AI Harness 宿主适配层与 Antigravity 原生插件集成架构

- **日期**：2026-11-27
- **锚点指纹**：`INTENT.md` = `ae4ec22d2574` · `CONSTRAINTS.md` = `ce3a1a7bba03`
- **取代关系**：不取代既有决策，在 `decisions/2026-11-27-05-CLI治理流入口存量仓逆向建图与MCP护栏扩容.md` 基础上，将 DoneGate 面向不同 AI Harness（DeepSeek Harness / Antigravity / 未来 Claude Code 与 Codex）的接入形态抽象为独立可增减的 L5 宿主适配器插件层（`runner/harnesses/`），并落地 Antigravity 原生插件与默认随身质检钩子。

## 当时的问题

DoneGate 此前默认深度适配 DeepSeek Harness（DSH），在扩展到 Antigravity、Claude Code、Codex 等多宿主环境时面临三处结构瓶颈：
1. **宿主接入缺乏统一插拔边界**：DSH 技能部署分散在 `skill/install-skills.mjs` 与 `install-dsh-web.cmd`，没有统一的 `detect / status / install / uninstall` 宿主适配协议，每接入一家新 Harness 容易在 CLI 入口堆积硬编码分支。
2. **`donegate mcp` 仅支持单项目启动目录**：未实现多工作区安全的 `--require-root`，且固定暴露 8 个工具（含 4 个驾驶舱导航工具），当用户在 Antigravity 中同时安装了独立的 `zoom-cockpit` 插件时，会造成导航工具重复暴露与上下文浪费。
3. **Antigravity 缺少原生生命周期护栏**：仅靠规则文本提醒容易被弱模型忽略，需要借助 Antigravity 原生 `hooks.json` 在 DoneGate 治理项目内自动执行随身编辑微门禁，同时确保对非 DoneGate 普通项目零开销静默跳过。

## 可选方案

- **方案 A（在 `runner/dsh/` 或独立外部仓库里单独维护 Antigravity 脚本）**：每家 Harness 写一套独立脚本，不共享注册表。代价：CLI 体验割裂，后续新增 Claude Code / Codex 时缺乏统一协议与自检口径。
- **方案 B（L5 `runner/harnesses/` 可插拔宿主适配层 + MCP `--require-root`/`--governance-only`）**：
  - 定义零依赖统一协议 `runner/harnesses/protocol.mjs` 与注册表 `runner/harnesses/index.mjs`（CLI 入口 `donegate harness list|status|install|uninstall`）；
  - 用薄适配器 `dsh-adapter.mjs` 包装既有 DSH 部署（零侵入 `runner/dsh/`）；
  - 落地完整 `antigravity-adapter.mjs` + `antigravity-assets.mjs`（原生插件包 + `--governance-only` 互补 MCP + 默认开启且仅限 DoneGate 仓生效的 `PostToolUse/PreInvocation/Stop` 随身质检钩子 + `agnix` 自动验收）；
  - 为 `claude-code` 与 `codex` 预留符合同一协议的可插拔占位，后续按文件独立增减。

## 选了哪个

选方案 B，分三部分实施：
1. **MCP 多工作区与纯治理模式**：升级 `runner/cockpit/cockpit-mcp.mjs` 与 `runner/cockpit/adapters/donegate-mcp-tools.mjs` 支持 `--require-root` 与 `--governance-only`，保持通用驾驶舱内核宿主无关。
2. **可插拔宿主适配层 `runner/harnesses/`**：新增 `protocol.mjs`、`dsh-adapter.mjs`、`antigravity-assets.mjs`、`antigravity-adapter.mjs`、`index.mjs`，接入 `runner/donegate.mjs` 快捷入口（保持 12 条核心命令不变），并纳入 `donegate-cli` 契约 scope 与公开包 `PUBLIC_PAYLOAD`。
3. **端到端验证与真机安装**：新增 `tests/stage25-harness-adapters-antigravity.test.mjs` 覆盖动态注册、`--require-root --governance-only` 多工作区隔离、`agnix` 零报错与随身质检钩子双态（普通仓静默 / DoneGate 仓拦截）回归，并实机安装至 `~/.gemini/config/plugins/donegate/`。

## 为什么

1. **与 `skill/adapters/` 保持同一架构哲学**：判定核与门禁对运行在哪个 AI Harness 上完全无感；新增 Claude Code 或 Codex 只需在 `runner/harnesses/` 增加单文件并注册一行，删除某家宿主也零残余。
2. **与独立 `zoom-cockpit` 插件完美互补**：默认 `--governance-only` 只暴露 `dg_status / dg_slice / dg_lint_edit / dg_check_node`，避免与 `zoom-cockpit` 的 `brief / locate / zoom / impact` 重叠；未装驾驶舱的用户可传 `--full-mcp` 一键开启全量 8 工具。
3. **默认随身质检既防偷懒又不扰民**：通过检测工作区 `INTENT.md` + `contracts/` 精准限定生效边界，非 DoneGate 普通仓库毫秒级静默放行，DoneGate 治理仓库则在每次 `edit_file/write_file` 后即时质检并在 `PreInvocation`/`Stop` 兜底拦截未修违规。

## 什么条件下翻案

- 若后续某家 Harness（如 Claude Code 或 Codex）的插件形态需要包含独立的本地 Web UI 进程而非仅配置 + MCP + 钩子，可在 `runner/harnesses/<id>/` 子目录内按需封装其宿主子模块，但仍须遵守 `protocol.mjs` 入口契约且禁止向 L0–L4 内核反向引入依赖。
- 若未来 Antigravity `PostToolUse` 钩子协议原生支持直接向模型返回诊断文本，可简化 `hooks/donegate-guard.mjs` 的临时警报中转文件逻辑，取消 `PreInvocation` 转发步骤。
