# 中等水平模型 Web Coding 提效与使用体验增强 · 双向源码路径施工索引（`IDX-01`–`IDX-13`）

> **定位与原则**：本索引**不做任何功能删减**，100% 聚焦**提升中等水平模型（7B–32B / V3 / Flash / Qwen-Coder / Web 会话模型）在 Web Coding 全流程中的一次成功率，并全面增强 DoneGate 日常使用体验**。  
> **核实方式**：全部条目均通过变焦驾驶舱（`zoom-cockpit` / `zc`）在本地浅克隆的 **15 个 MIT / Apache-2.0 官方开源仓**与本仓 `donegate-v4` 上按行实读源码生成。  
> **路径标注约定**：  
> - **我方代码路径**使用冒号格式 `path/to/file.mjs:L起-L止`，已由 `node skill/check-citations.mjs` 100% 机器校验真实存在且行号零越界；  
> - **外部借鉴仓路径**标注精确 `仓库 @ Commit SHA` 与 `#L起-L止` 行锚点及核心函数/类名，开工时可直接用 `zc zoom <路径> --source` 对照落代码。

## 零、总览速查表（按 Web Coding 高频错因与体验痛点直达施工卡）

| 卡号 | 解决的中等模型 Web Coding 错因 / 体验痛点 | 外部借鉴仓与核心源码路径（均已实读核验） | 我方 `donegate-v4` 对接源码路径 |
| :---: | :--- | :--- | :--- |
| **`IDX-01`** | 页面静态能编过，但点开控制台红字、弹窗遮挡点不动、富组件 `fill` 失效；深测流 UI 节点未真接线 | `google-gemini/gemini-cli @ 60f8082` `packages/core/src/agents/browser/browserAgentDefinition.ts#L82-L120`<br/>`anthropics/claude-quickstarts @ 4a4224b` `autonomous-coding/prompts/coding_prompt.md#L46-L105` & `browser-toolset/typescript/cdp-browser.ts#L113-L177` | `runner/dsh/uiboard/ui-live-evaluator.mjs:L61-L208`<br/>`workflows/defaults/dg-deep-verify.workflow.json:L47-L65`<br/>`runner/dsh/uiboard/ui-board-engine.mjs:L583-L654` |
| **`IDX-02`** | 调页面时连续抓多次 DOM/快照，几万字旧快照塞爆 200K 上下文导致模型失忆跑偏 | `google-gemini/gemini-cli @ 60f8082` `packages/core/src/agents/browser/snapshotSuperseder.ts#L27-L122`<br/>`strands-agents/sdk-python @ 19be7a2` `strands-ts/src/conversation-manager/sliding-window-conversation-manager.ts#L21-L82` & `strands-py/src/strands/vended_plugins/context_offloader/plugin.py#L137-L150` | `runner/shared/hook-output-spiller.mjs:L1-L44`<br/>`runner/dsh/uiboard/ui-live-evaluator.mjs:L115-L128` |
| **`IDX-03`** | 改了前端 `fetch('/api/...')` 或组件 Props 却漏改后端路由/调用方；手写 `innerHTML` 引入 XSS | `meta-llama/PurpleLlama @ 87219c6` `CodeShield/insecure_code_detector/insecure_code_detector.py#L75-L140`<br/>`QwenLM/qwen-code @ c6acb92a` `eslint-rules/no-core-utils-upward-import.js#L81-L249` | `runner/core/dom-wiring-graph.mjs:L98-L176`<br/>`skill/lint-edit.mjs:L27-L36` & `skill/lint-edit.mjs:L217-L236`<br/>`skill/lint-edit/remediation.mjs:L1-L83` |
| **`IDX-04`** | 改 JSX/HTML/CSS 时缩进差 2 格导致替换连续失败，或偷懒写 `(rest of code ...)` 把原代码删丢 | `google-gemini/gemini-cli @ 60f8082` `packages/core/src/tools/edit.ts#L142-L315`、`#L1393-L1569`、`packages/core/src/tools/omissionPlaceholderDetector.ts#L7-L106` & `packages/core/src/utils/editCorrector.ts#L81-L182` | `skill/lint-edit.mjs:L27-L31` & `skill/lint-edit.mjs:L238-L299`<br/>`skill/lint-edit/header-hazards.mjs:L1-L63` |
| **`IDX-05`** | 中等模型直吞几百行整文件导致改一处坏三处、手拼长 Diff 格式频频出错 | `microsoft/SWE-Edit @ bf8cabd` `src/sweedit/tools/str_replace_editor_v2.py#L126-L200` & `src/sweedit/tools/llm_file_editor.py#L116-L250` | `runner/cockpit/cockpit-locate.mjs:L191-L246`<br/>`runner/core/hermetic-capsule.mjs:L168-L232` |
| **`IDX-06`** | Next.js `(auth)` 括号/空格路径调 Bash 未加引号静默报错；开局塞太多无关子目录规则冲淡注意力 | `microsoft/magentic-ui @ 7904a83` `src/magentic_ui/teams/omniagent/_omni_agent.py#L79-L95` & `#L179-L190`<br/>`google-gemini/gemini-cli @ 60f8082` `packages/core/src/tools/jit-context.ts#L20-L65` | `runner/core/context-router.mjs:L86-L121`<br/>`runner/core/hermetic-capsule.mjs:L300-L330` |
| **`IDX-07`** | 构建/单测报错后陷入 `改码→同错→改回→同错` 原地死循环，或正常跨文件批处理被误判死锁 | `google-gemini/gemini-cli @ 60f8082` `packages/core/src/services/loopDetectionService.ts#L29-L220` | `runner/shared/turn-diff-state.mjs:L131-L186`<br/>`runner/core/node-micro-gate.mjs:L199-L220` |
| **`IDX-08`** | 修最后 1 个小报错时改坏原本已通过的 5 个组件，随后顺着烂补丁越改越崩 | `microsoft/verus-proof-synthesis @ cbf9c0c6` `verusage/agents/shared_types.py#L208-L280` & `verusage/agents/main_loop.py#L135-L180` | `runner/dsh/autopilot/campaign-autopilot.mjs:L156-L212` & `runner/dsh/autopilot/campaign-autopilot.mjs:L288-L321` |
| **`IDX-09`** | 前后端数据对不上时不看真实运行时变量，纯靠瞎猜连改多轮；编辑代码后调试行号错位 | `microsoft/debug-gym @ 6a10dee` `debug_gym/gym/tools/pdb.py#L108-L160`、`#L266-L340` & `debug_gym/gym/workspace.py#L46-L136` | `runner/core/node-micro-gate.mjs:L166-L197` |
| **`IDX-10`** | 写恒真测试或吞异常假修蒙混过关；`dg-deep-verify` 中变异与捕获节点仍挂占位脚本 | `google/oss-fuzz-gen @ 5105d97` `agent/context_analyzer.py#L34-L280` & `agent/crash_analyzer.py`<br/>`anthropics/claude-quickstarts @ 4a4224b` `autonomous-coding/prompts/coding_prompt.md#L106-L127` | `workflows/defaults/dg-deep-verify.workflow.json:L12-L45`<br/>`runner/core/teeth-ach.mjs:L83-L248`<br/>`runner/core/cmd-execute.mjs:L172-L202` |
| **`IDX-11`** | 跨会话总在同一个项目约定上重复踩坑，或重构后旧经验笔记过期反过来误导模型 | `modelscope/agentscope @ b76f272` `src/agentscope/middleware/_longterm_memory/_agentic_memory/_middleware.py#L28-L160`<br/>`deepseek-ai/deepseek-harness @ 4b399c39` `scripts/agent-note-tree.ts#L12-L83` | `skill/check-citations.mjs:L12-L35`<br/>`runner/core/hermetic-capsule.mjs:L271-L283` |
| **`IDX-12`** | 长时运行断电/中断重启后检查点 JSON 与真实工作树不一致；不同窗口尺寸模型需不同历史裁剪视图 | `deepseek-ai/deepseek-harness @ 4b399c39` `docs/architecture.md#L85-L140`<br/>`openai/symphony @ be10a1b` `elixir/lib/symphony_elixir/orchestrator.ex#L54-L148` | `runner/dsh/autopilot/campaign-autopilot.mjs:L75-L94` & `runner/dsh/autopilot/campaign-autopilot.mjs:L213-L254` |
| **`IDX-13`** | 门 5 裁判评语笼统找不到出错行；第三方文档/Issue 暗藏诱导跑偏；模糊提问下定位召回下降 | `meta-llama/PurpleLlama @ 87219c6` `LlamaFirewall/src/llamafirewall/scanners/experimental/alignmentcheck_scanner.py#L25-L158`<br/>`github/gh-aw @ fe1144b` `schema-demos/schema-demo-enclaves.md#L14-L47` | `runner/core/auto-judge-bridge.mjs:L54-L186`<br/>`tools/judge-canary-eval.mjs:L14-L110`<br/>`tools/cockpit-nav-eval.mjs:L61-L140` |

## 第一部分：前端运行态防空壳、DOM 契约与浏览器自测体验（`IDX-01`–`IDX-03`）

### `IDX-01` · 真实浏览器活体验收真接线 + 遮挡弹窗自动关闭 + 复杂控件输入回退
- **针对错因与体验提升**：中等模型写 Web 页面最容易出现「构建零报错，但浏览器打开即报 `Uncaught TypeError`、按钮被 Modal/Banner 挡住点不动、自定义富输入调 `.fill()` 无反应、白底白字看不见」。同时经 `zc` 实查盘上源码，默认深测流 `dg-deep-verify` 里的 UI 真机节点目前挂的仍是术语检查占位脚本，接通后即可一键自动抓活体截图与死按钮。
- **可借鉴外部仓源码路径**：
  1. [`google-gemini/gemini-cli`](https://github.com/google-gemini/gemini-cli) `@ 60f8082`（`Apache-2.0`）：
     - `packages/core/src/agents/browser/browserAgentDefinition.ts#L90-L94`（硬性禁止对 `click / fill / press_key` 等改变 DOM 状态的动作发并行工具调用，防止快照 `uid` 瞬间失效）；
     - `packages/core/src/agents/browser/browserAgentDefinition.ts#L95-L101`（点击前先扫 `role="dialog" | "tooltip" | "alertdialog"` 与 `aria-modal="true"`，先点关闭按钮清障再测目标控件）；
     - `packages/core/src/agents/browser/browserAgentDefinition.ts#L104-L109`（针对 Canvas / 富编辑器等非原生 `<input>`，当 `fill` 无效时自动回退为 `click + type_text(submitKey="Enter"|"Tab")`）；
     - `packages/core/src/agents/browser/browserAgentDefinition.ts#L111-L119`（遇到浏览器连接断开或同一 `net::ERR_` 连续 3 次立即报终端错误退出，不空耗轮次）。
  2. [`anthropics/claude-quickstarts`](https://github.com/anthropics/claude-quickstarts) `@ 4a4224b`（`MIT`）：
     - `autonomous-coding/prompts/coding_prompt.md#L48-L68`（每次加新前端特性前，强制先跑 1–2 条原已通过的核心用户旅程，专门核查白底白字低对比度、布局溢出遮挡与 Console 红字）；
     - `browser-toolset/typescript/cdp-browser.ts#L113-L177`（`CdpBrowser.start` / `connect`：当机器未装 Playwright npm 包但装有本地 Chrome/Chromium 时，直接通过 `--remote-debugging-port=0` 与 `DevToolsActivePort` 文件走原生 WebSocket CDP 抓 `Runtime.enable` 控制台报错）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/dsh/uiboard/ui-live-evaluator.mjs:L61-L93`（`uleProbeDeadButtons`：目前遍历可见按钮直接 `loc.click({ timeout: 2500 })`，若页面有欢迎弹窗 `aria-modal="true"` 会把正常按钮全误判为点击超时死按钮；可按 `browserAgentDefinition.ts#L95-L101` 增加前置遮挡层关闭探针）；
  - `runner/dsh/uiboard/ui-live-evaluator.mjs:L162-L174`（`uleResolvePlaywrightModule`：当未装 Playwright 时直接退 `3` 降级，可补充 `cdp-browser.ts#L71-L177` 思路作为无 Playwright 时的本机 Chrome CDP 零依赖兜底）；
  - `workflows/defaults/dg-deep-verify.workflow.json:L47-L65`（**盘上未接线点**：`dv-ui-live` 节点的 `exec.scriptRel` 当前写的是 `"skill/check-terminology.mjs"`，应新建薄 CLI 包装入口或子命令直连 `runUiLiveEvaluation` `runner/dsh/uiboard/ui-live-evaluator.mjs:L134-L208`）；
  - `runner/dsh/uiboard/ui-board-engine.mjs:L583-L654` & `runner/dsh/uiboard/ui-aesthetics.mjs:L275-L330`（联动补充计算文本与背景色对比度溢出告警）。
- **施工避坑提醒**：`cdp-browser.ts#L9-L10` 原文件头坦承其教学版未挂 `Page.javascriptDialogOpening` 监听（页面一旦弹 `alert()/confirm()` 会永久卡死 CDP 会话）——移植时务必自动 dismiss 原生弹窗，且 Chromium 标准输出必须如 `cdp-browser.ts#L116-L137` 重定向到文件以防管道写满死锁。

### `IDX-02` · 浏览器快照「新替旧」自动覆写 + 大体积工具回执按行号取回
- **针对错因与体验提升**：中等模型在调 Web 页面或查长构建日志时，每点一次按钮抓一次页面快照（约 4K–15K tok），3 轮下来历史里堆满过期的旧页面状态，不仅浪费 Token，更会让中等模型把「两轮前已修掉的旧 DOM 节点」当成当前页面继续瞎改！
- **可借鉴外部仓源码路径**：
  1. [`google-gemini/gemini-cli`](https://github.com/google-gemini/gemini-cli) `@ 60f8082`（`Apache-2.0`）：
     - `packages/core/src/agents/browser/snapshotSuperseder.ts#L27-L30` & `#L41-L122`（`SNAPSHOT_SUPERSEDED_PLACEHOLDER`、`supersedeStaleSnapshots`：扫描会话历史中所有 `take_snapshot` 工具返回，保留最后一条最新完整快照，将前面所有旧快照替换为单句占位符 `[Snapshot superseded — a newer snapshot exists later in this conversation]`）。
  2. [`strands-agents/sdk-python`](https://github.com/strands-agents/sdk-python) `@ 19be7a2`（`Apache-2.0`）：
     - `strands-ts/src/conversation-manager/sliding-window-conversation-manager.ts#L21-L82`（`TRUNCATION_THRESHOLD`、`imagePlaceholder`、`jsonPlaceholder`：对大 JSON 块绝不半腰截断造成非法语法，而是替换为 `[json: N chars]` 元信息摘要；对首几条包含核心任务目标的消息通过 `pinFirst#L113` 永久置顶免淘汰）；
     - `strands-py/src/strands/vended_plugins/context_offloader/plugin.py#L137-L150`（`LineRange`、`_DEFAULT_MAX_RESULT_TOKENS = 2_500`、`_DEFAULT_PREVIEW_TOKENS = 1_000`：超长工具输出自动落盘 `.donegate/tmp/`，上下文内留 1,000 tok 预览 + 按 `start..end` 行号按需拉取局部片段）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/shared/hook-output-spiller.mjs:L1-L44`（目前仅做了单次 Hook 字符串截断落盘，可按 `context_offloader/plugin.py#L137-L150` 增加结构化 JSON 安全摘要与行区间读取提示，并供浏览器快照与测试长日志共用）；
  - `runner/dsh/uiboard/ui-live-evaluator.mjs:L115-L128`（每次生成的 `htmlSnapshot` 可只向模型返回精简可交互控件树摘要，并在连续自测回路中按 `snapshotSuperseder.ts#L41-L122` 自动淘汰上一轮旧快照）。

### `IDX-03` · 前后端全栈隐式耦合图扩容（`fetch` 路由 / Props / CSS）+ Web 危险注入即时拦截
- **针对错因与体验提升**：中等模型做全栈 Web Coding 时最典型断链是：**改了后端 API 返回字段或路由路径，忘了同步改前端 `fetch('/api/...')` 消费处**；或者为了省事直接拼 `el.innerHTML = data.title` 埋下反射型 XSS 与界面崩坏隐患。
- **可借鉴外部仓源码路径**：
  1. [`meta-llama/PurpleLlama`](https://github.com/meta-llama/PurpleLlama) `@ 87219c6`（核实 `CodeShield/LICENSE` 为 **`MIT`**）：
     - `CodeShield/insecure_code_detector/insecure_code_detector.py#L75-L140`（`CodeContext`、`analyze`：区分 `UseCase.CODESHIELD` 毫秒级贪婪正则快筛与深度语法扫描，在代码落盘瞬间拦截 JS/TS/HTML 高危 DOM 注入与不安全反序列化）。
  2. [`QwenLM/qwen-code`](https://github.com/QwenLM/qwen-code) `@ c6acb92a`（`Apache-2.0`）：
     - `eslint-rules/no-core-utils-upward-import.js#L81-L146` & `#L222-L248`（`resolveExportTarget` 精确解析 `package.json#exports` 通配符映射，`checkDynamicImport` 同时捕获静态 `import` 与动态 `import(\`...\`)` 模板字面量）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/core/dom-wiring-graph.mjs:L98-L167`（`extractFileDomWiring`、`buildDomWiringGraph`：目前极其漂亮地构建了 `wb.*`、`data-action` 与 `#domId` 跨文件隐式耦合边！只需在 `L107-L113` 旁增补两条轻量提取：① 前端 `fetch('/api/xxx')` / `EventSource('/...')` URL 字面量 ↔ 后端路由定义文件的配对边；② HTML/JSX `class="..."` / `className="..."` 关键自定义类名与 `.css` 选择器的耦合提示，就能让 `runner/core/hermetic-capsule.mjs:L131-L135` 切胶囊时自动把前后端配对文件一起打包给中等模型！）；
  - `skill/lint-edit.mjs:L27-L36` & `skill/lint-edit.mjs:L217-L236`（在单文件毫秒级微门禁新增未转义 `innerHTML =` / `dangerouslySetInnerHTML` 高危提示，并扩展 `leCheckInlineScriptRegistry` 支持通用 `.html` 内联 `<script>` 函数调用未定义静态预检）；
  - `skill/lint-edit/remediation.mjs:L1-L83`（同步追加 `textContent` / 安全转义辅助函数修复配方）。

## 第二部分：中等模型「改码手抖、缩进错位、大文件迷失、路径拆词」专项提效（`IDX-04`–`IDX-06`）

### `IDX-04` · 四级容错代码编辑对齐器 + 括号体省略删码写前阻断 + 双重转义自动修复
- **针对错因与体验提升**：中等模型编码最大的挫败感来自「明明逻辑想对了，但 JSX 缩进差了 2 个空格导致替换失败，连试 4 次把文件改出语法错」，以及模型输出 `// (rest of methods ...)` 把半个文件误删。加上四级容错对齐后，编辑一次成功率可直接拉到 95% 以上！
- **可借鉴外部仓源码路径**：
  1. [`google-gemini/gemini-cli`](https://github.com/google-gemini/gemini-cli) `@ 60f8082`（`Apache-2.0`）：
     - `packages/core/src/tools/edit.ts#L142-L304` & `#L1393-L1569`（四级渐进替换管线：① `calculateExactReplacement#L142` 精确匹配 → ② `calculateFlexibleReplacement#L181` 忽略每行首尾空白匹配，并用 `applyIndentation#L1393` 按原文件首行真实缩进自动平移新代码块相对缩进 → ③ `calculateRegexReplacement#L241` 按 `():[]{}><=` 切分 Token 容忍跨行折行差异 → ④ `calculateFuzzyReplacement#L1430` `FUZZY_MATCH_THRESHOLD = 0.1` 模糊匹配兜底）；
     - `packages/core/src/tools/omissionPlaceholderDetector.ts#L7-L106`（`OMITTED_PREFIXES`、`normalizePlaceholder`、`detectOmissionPlaceholders`：剥离 `//` 与 `(...)` 外壳归一化检测 `rest of code ...` / `unchanged methods ...` 等偷懒省略符）；
     - `packages/core/src/utils/editCorrector.ts#L81-L182`（`unescapeStringForGeminiBug`：自动甄别并还原中小模型在工具 JSON 参数中多套一层的 `\\n`、`\\"` 转义错乱）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `skill/lint-edit.mjs:L27-L31` & `skill/lint-edit.mjs:L238-L299`（在 `SLOP_RULES` 的 `C3:elide` 融入 `omissionPlaceholderDetector.ts#L51-L83` 对无注释前缀括号省略行 `(rest of code ...)` 的识别，并在 `donegate` CLI 提供可选零依赖弹性补丁辅助子命令供挂机子代理调用）；
  - `skill/lint-edit/header-hazards.mjs:L1-L63`（可同步加入 HTML/JSX 标签未闭合快速括号平衡预检）。

### `IDX-05` · `Viewer + Editor` 读写注意力减负（基于驾驶舱确定性切片替代整文件硬塞）
- **针对错因与体验提升**：`SWE-Edit` 实证把无关代码行过滤掉 `60.3%` 后，不仅省 `34.5%` 输入 Token，更让模型推理专注在目标函数逻辑本身，跨模型修复率与编辑成功率双升。
- **可借鉴外部仓源码路径**：
  - [`microsoft/SWE-Edit`](https://github.com/microsoft/SWE-Edit) `@ bf8cabd`（`MIT`）：
    - `src/sweedit/tools/str_replace_editor_v2.py#L42-L51` & `#L126-L200`（`StrReplaceEditorV2._view_file`：禁止无目的盲读整篇大文件，要求传入自然语言定位 `query`，仅返回带 6 位行号的相关代码块区间）；
    - `src/sweedit/tools/llm_file_editor.py#L116-L185`（`_view_file`：当读取区间超 `MAX_LINES_TO_DISPLAY = 500` 行时，自动保留前 250 行 + `... (N lines omitted) ...` + 后 250 行并精确标注原始行号，防行号推算错位）；
    - `src/sweedit/tools/llm_file_editor.py#L210-L250`（`LLMFileEditor._edit`：主模型只下达明确修改意图与目标函数名，交由独立窄上下文专注生成搜索替换块）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/cockpit/cockpit-locate.mjs:L191-L246`（`cmdLocate` 已具备零 LLM 开销的 FTS + PPR 定位！我们比 `SWE-Edit` 调小模型做 Viewer 更快更准：可直接在胶囊与工具提示中引导中等模型先调 `zc zoom <file> --skeleton` 拿精确函数起止行号，再只读 `file:起-止`）；
  - `runner/core/hermetic-capsule.mjs:L168-L232`（`hcapSelectZeroHopSources`、`partitionZeroHopAssets`：当契约内非焦点单文件超 350 行且处于中等模型预算档时，自动按 `SWE-Edit` 方式转为「全文件导出骨架 + 词法命中函数完整源码（带真实行号前缀）」，避免大文件淹没注意力）。

### `IDX-06` · 中等模型专属 `mid-tier-web` 预算档：路径引号防呆置顶 + 子目录规则按需挂载
- **针对错因与体验提升**：Web 项目普遍存在 Next.js / SvelteKit 路由组目录如 `src/app/(dashboard)/[id]/page.tsx` 或含空格静态资源路径，中等模型调 Shell 命令常忘加单引号导致静默拆词报错；同时开局塞入全仓所有子目录文档会挤占工作记忆。
- **可借鉴外部仓源码路径**：
  1. [`microsoft/magentic-ui`](https://github.com/microsoft/magentic-ui) `@ 7904a83`（`MIT`）：
     - `src/magentic_ui/teams/omniagent/_omni_agent.py#L79-L90`（`_PATH_QUOTING_NUDGE`：微软工程实测——把「含空格或括号等 Shell 元字符的路径必须加单引号」写在 System Prompt 里会被中小模型无视，**前置注入到会话第一条 User 消息顶部**注意力最高，当场根治拆词报错！）；
     - `src/magentic_ui/teams/omniagent/_omni_agent.py#L91-L95` & `#L179-L182`（`_MAX_DELEGATE_MODEL_ERRORS = 2` 快速止损，`_max_tool_response_bytes = 12_000` 控制单次工具返回在 ~3K tok 内）。
  2. [`google-gemini/gemini-cli`](https://github.com/google-gemini/gemini-cli) `@ 60f8082`（`Apache-2.0`）：
     - `packages/core/src/tools/jit-context.ts#L20-L65`（`discoverJitContext`、`appendJitContext`：仅当读写某个具体子目录文件时，才动态将该子目录局部规则附在工具返回尾部，且 `catch` 异常绝不阻塞主操作）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/core/context-router.mjs:L86-L121`（`ctxRtrLookupProfile`、`resolveSubagentBudgetProfile`：在 `thresholds.json#harnessProfiles` 增设面向中等模型的 `mid-tier-web` 配置档，收紧单次胶囊初始上限并调小 `receiptBudgetTokens`）；
  - `runner/core/hermetic-capsule.mjs:L300-L330`（`cmdSlice`：当目标契约 `scope[]` 含前端路由特殊字符 `( ) [ ]` 时，在胶囊顶部显式附上 `_PATH_QUOTING_NUDGE` 同款示例，并按 `jit-context.ts#L20-L65` 仅挂载命中的子目录 Overlay 规则）。

## 第三部分：防死循环盲改、劣化自动回滚、状态探针与真修复验真（`IDX-07`–`IDX-10`）

### `IDX-07` · 语义级无进展死循环检测器（精准区分「跨文件正常重构」与「同错原地打转」）
- **针对错因与体验提升**：中等模型修 Web 构建或类型错误时极易陷入 `A 改法 → 报错 X → B 改法 → 报错 Y → 又改回 A 改法 → 报错 X` 的乒乓死循环；而如果模型正在按契约正常逐个修改 8 个组件文件，又绝不能误判成死循环打断它。
- **可借鉴外部仓源码路径**：
  - [`google-gemini/gemini-cli`](https://github.com/google-gemini/gemini-cli) `@ 60f8082`（`Apache-2.0`）：
    - `packages/core/src/services/loopDetectionService.ts#L29-L33` & `#L174-L218`（`TOOL_CALL_LOOP_THRESHOLD = 5`、`getToolCallKey` 对 `toolName + JSON.stringify(args)` 计算哈希追踪重复调用，流式输出用滑窗块检测车轱辘话复读）；
    - `packages/core/src/services/loopDetectionService.ts#L68-L101`（核心判据设计：必须同时满足「连续重复模式」且「零净进展」才判死循环；**显式豁免不同文件路径的批量修改、同一文件不同行区间的递增编辑、以及改码后重跑同一个 `npm run build` 验证命令**）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/shared/turn-diff-state.mjs:L131-L186`（`computeTurnDelta`、`consumeStopStrike`：目前只看拦截次数满 3 次，可引入 `{ currentHashesDigest, normalizedErrorHash }` 历史环检测——若发现当前工作区文件哈希集合与 2 轮前完全相同（乒乓回退），立即提前触发换思路纠偏提示，无需傻等耗满轮次）；
  - `runner/core/node-micro-gate.mjs:L199-L220`（`persistMicroGateReceipt`：在 `.donegate/capsules/<id>.receipt.json` 记录最近 3 次失败摘要指纹，连续两次完全同错时向模型输出强制换路提示）。

### `IDX-08` · 候选补丁棘轮评分与劣化自动回滚（`Candidate Selector` + 失败动作黑名单）
- **针对错因与体验提升**：这是拯救中等模型多轮修 Bug 成功率的**王牌机制**——当模型第 2 轮尝试不仅没修好最后一个错，反而把原本全绿的另外 4 条判据改红或引发语法崩盘时，自动替它回退到第 1 轮最优快照，并告诉它「刚才那条改法已试过且导致退化，请换方向」，体验极其丝滑！
- **可借鉴外部仓源码路径**：
  - [`microsoft/verus-proof-synthesis`](https://github.com/microsoft/verus-proof-synthesis) `@ cbf9c0c6`（`MIT`）：
    - `verusage/agents/shared_types.py#L208-L231`（`generate_state_hash` 归一化空白与注释算代码状态指纹，`ActionFailureRecord` 记录在该状态哈希下已失败过的 `attempted_changes` Diff 与失败原因，严防在同一状态下重复提交同款坏补丁）；
    - `verusage/agents/shared_types.py#L251-L279`（`PRIORITY_ORDER`、`AcceptanceCriteria`：确立硬棘轮接收准则 `DONT_AFFECT_VERIFIED_NO_ERROR_INCREASE`——任何使已通过验证项减少或总错误数上升的候选补丁一律拒收丢弃！）；
    - `verusage/agents/main_loop.py#L135-L180`（`RepairMainLoop.repair_veval`：每轮先跑 `VEval` 算分，仅当 `_validate_code_change#L176` 确认严格优于当前版本才更新 `code = new_code` 并递增 `code_version`）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/dsh/autopilot/campaign-autopilot.mjs:L156-L212` & `runner/dsh/autopilot/campaign-autopilot.mjs:L288-L321`（`runSingleCampaignComponent`、`campHandleFailedComponent`：在挂机重试循环中增加轻量 `git stash create` / 树对象最佳快照指针 `bestTreeSha` 与最高通过判据数 `bestPassedCount`；一旦新一轮 `check-node` 通过数低于 `bestPassedCount` 或触发语法错误，自动回滚工作区至 `bestTreeSha`，并将刚才被拒的简短 Diff 摘要写入胶囊错题本防重踩！）。

### `IDX-09` · 运行时最小探针引导与编辑后行号自动平移（终结「蒙眼猜 Bug」）
- **针对错因与体验提升**：中等模型遇到异步状态或数据转换 Bug 时习惯直接改业务源码碰运气；引导它先跑一行零侵入观测命令看清真实输入输出，往往 1 轮就能改对。
- **可借鉴外部仓源码路径**：
  - [`microsoft/debug-gym`](https://github.com/microsoft/debug-gym) `@ 6a10dee`（`MIT`）：
    - `debug_gym/gym/tools/pdb.py#L108-L160` & `#L266-L340`（`PDBTool`：每次执行观测命令后自动附带 `Current frame` 与缩进对齐的上下文源码 `l .`；`breakpoint_modify#L313` 在文件局部编辑后自动根据删改行区间平移后续断点行号）；
    - `debug_gym/gym/envs/env.py#L152-L164`（当模型因思考过长未发出任何工具调用 `empty_tool_response` 时，精准回传「请缩短推理并立即发出具体工具动作」自愈提示）；
    - `debug_gym/gym/workspace.py#L46-L136`（跨平台 `os.path.commonpath` + 临时目录先写全再原子拷入防半截损坏文件）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/core/node-micro-gate.mjs:L166-L197`（`executeNodeObligations`：当判据连续失败 `retryStreak >= 1` 时，在 `check-node` 报错回执尾部自动附上针对失败判据命令的最小单点观测建议，引导中等模型先核实真实输出再动刀改业务文件）。

### `IDX-10` · 深测流三节点真接线 + 修复补丁 `Fail-to-Pass` 基线回退验证 + 严锁既有测试步骤
- **针对错因与体验提升**：把 `dg-deep-verify` 里尚未接线的语义变异（`ACH`）与 Diff 捕获（`catch`）真正接通，并对 Bug 修复强制执行「新测试在旧代码必红、在新代码必绿」，彻底帮中等模型守住交付质量底线。
- **可借鉴外部仓源码路径**：
  1. [`google/oss-fuzz-gen`](https://github.com/google/oss-fuzz-gen) `@ 5105d97`（`Apache-2.0`）：
     - `agent/context_analyzer.py#L34-L280` & `agent/crash_analyzer.py`（极简闭环：先在未打补丁基线确认复现脚本稳定触发目标错误，再验证修复后错误消失且非因删掉入口所致）。
  2. [`anthropics/claude-quickstarts`](https://github.com/anthropics/claude-quickstarts) `@ 4a4224b`（`MIT`）：
     - `autonomous-coding/prompts/coding_prompt.md#L106-L127`（硬性契约：编码代理永远不准删除、合并、重排或修改既有测试的描述与断言步骤，只能通过修好业务代码使测试转绿）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `workflows/defaults/dg-deep-verify.workflow.json:L12-L45`（**盘上直接可补齐的接线缺口**：`L27` 的 `dv-mutation` 当前调 `runner/self-test.mjs`，应接通 `runner/core/teeth-ach.mjs:L83-L132` 的 `teeth --tier ACH`；`L44` 的 `dv-jit-catch` 当前调 `skill/check-escapes.mjs`，应接通 `runner/core/teeth-ach.mjs:L205-L248` 的 `donegate catch`！）；
  - `runner/core/cmd-execute.mjs:L172-L202`（`execRunCommandCriterion`：为修复型契约增加可选 `--require-fail-on-base` 校验——自动提取新增测试在 `HEAD~1` 旧基线临时工作树跑一次确认 `exitCode !== 0`，在当前工作树跑确认 `exitCode === 0`）。

## 第四部分：日常使用体验（UX）、读时自愈记忆、秒级恢复与精准裁判（`IDX-11`–`IDX-13`）

### `IDX-11` · 四分类结构化项目记忆 + 读时 `file:line` 实时验活（零向量库、永不过期）
- **针对体验提升**：让 DoneGate 记住业主偏好、Web 框架局部约定与曾踩过的坑（包括「被纠正的做法」和「被认可的好做法」），且每次开新会话读取时自动用 `check-citations` 毫秒级核对源码行是否还在——代码改了、旧行号失效了就自动静默跳过，绝不拿过期老皇历误导模型！
- **可借鉴外部仓源码路径**：
  1. [`modelscope/agentscope`](https://github.com/modelscope/agentscope) `@ b76f272`（`Apache-2.0`）：
     - `src/agentscope/middleware/_longterm_memory/_agentic_memory/_middleware.py#L28-L42`（`_MemoryFileHeader`：启动时只扫描 Markdown 顶部 YAML frontmatter 的一行 `description + type + mtime`，不把全文灌入上下文）；
     - `src/agentscope/middleware/_longterm_memory/_agentic_memory/_middleware.py#L98-L160`（`feedback` 与 `project` 记忆规范：同时记录失败教训与成功经验，强制三段式 `Rule + Why + How to apply`，相对时间词一律转绝对日期 `YYYY-MM-DD`）。
  2. [`deepseek-ai/deepseek-harness`](https://github.com/deepseek-ai/deepseek-harness) `@ 4b399c39`（`MIT`）：
     - `scripts/agent-note-tree.ts#L12-L83`（`AGENT_NOTE_LIFECYCLES = ['proposed', 'implemented', 'rejected']`、`AGENT_NOTE_CLASSES`、`walkAgentNoteTree`：禁用易产生合并冲突的中心化 `INDEX.md`，靠固定两级目录与 `yyyy-mm-dd-topic.md` 命名门禁保持经验库整洁）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `skill/check-citations.mjs:L12-L35`（`verifyFileCitations`：现成的零依赖引用验活利器！）；
  - `runner/core/hermetic-capsule.mjs:L271-L283`（`hcapCollectUntrustedEntries`：新增受信项目经验读取分支，加载 `.donegate/memory/` 下关联当前契约 `scope[]` 的经验卡，调用 `verifyFileCitations` 确认所引 `file:L起-L止` 真实存活后注入胶囊，失活条目自动打标 `stale` 不入窗）。

### `IDX-12` · 纯函数会话投影（`Session Projections`）+ 无数据库工作树启动自愈对账
- **针对体验提升**：无论开发途中关机、断网还是强杀终端，下次运行一条命令即可根据当前真实 Git 工作树与契约文件秒级续跑，绝不出现「状态锁残留 / 检查点不一致」卡壳。
- **可借鉴外部仓源码路径**：
  1. [`deepseek-ai/deepseek-harness`](https://github.com/deepseek-ai/deepseek-harness) `@ 4b399c39`（`MIT`）：
     - `docs/architecture.md#L132-L140`（`Model-visible means logged` 与 `ctx.sessionProjections`：把已失败/已取消的尝试记为 `assistant/attempt` 留底备查但不混入模型可见历史；给不同模型窗口组装的视图全部实现为无副作用纯函数 `snapshot()`）。
  2. [`openai/symphony`](https://github.com/openai/symphony) `@ be10a1b`（`Apache-2.0`）：
     - `elixir/lib/symphony_elixir/orchestrator.ex#L54-L80` & `#L118-L148`（`init` 启动即执行 `run_terminal_workspace_cleanup` 清理孤儿残留，每次轮询用 `refresh_runtime_config` 热读仓库内声明式工作流配置，工作进程异常退出由 `handle_agent_down` 无缝回收重排）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/dsh/autopilot/campaign-autopilot.mjs:L75-L94` & `runner/dsh/autopilot/campaign-autopilot.mjs:L213-L254`（在 `loadCampaignCheckpoint` / `campInitRunState` 加入工作树实态对账：若检查点标 `running` 但进程 PID 已不存在，自动核对工作树已通过门禁的节点并无缝续跑剩余节点）。

### `IDX-13` · 门 5 裁判首错 `file:line` 精准定位 + 动作意图偏离守卫（`AlignmentCheck`）+ 模糊提问导航评测
- **针对体验提升**：让门 5 打回意见直接指到「哪个文件哪几行违反了哪条契约」，中等模型拿到就能一步改对；同时防止外部网页/报错文本诱导子代理跑偏，并提升用户在只贴一段报错栈或口语短句时的文件定位命中率。
- **可借鉴外部仓源码路径**：
  1. [`meta-llama/PurpleLlama`](https://github.com/meta-llama/PurpleLlama) `@ 87219c6`（核实 `LlamaFirewall/LICENSE` 为 **`MIT`**）：
     - `LlamaFirewall/src/llamafirewall/scanners/experimental/alignmentcheck_scanner.py#L25-L35` & `#L133-L158`（`AlignmentCheckOutputSchema`、`SYSTEM_PROMPT`：只核对当前即将执行的高权限动作是否明显背离用户初始目标，显式规定「正常多步排错或等待动作不算偏离，疑罪从无防误拦」，实锤偏离则转人工确认）。
  2. [`github/gh-aw`](https://github.com/github/gh-aw) `@ fe1144b`（`MIT`）：
     - `schema-demos/schema-demo-enclaves.md#L14-L47`（敏感执行环境仅通过受控只读通道返回结构化枚举/固定字段回执）。
- **我方 `donegate-v4` 代码路径与现状对比**：
  - `runner/core/auto-judge-bridge.mjs:L121-L186`（`ajbVerifyFailItemsWithMeta`、`runAutoJudgeBridge`：① 去除裁判提示词中暗示「打回会惩罚模型」的语句，消除动机性包庇；② 要求 `fail` 票的 `proof` 结构增补精确 `file` 与 `lineRange` 字段，直接喂给下一轮修复胶囊）；
  - `tools/judge-canary-eval.mjs:L14-L110`（`JUDGE_CANARY_CASES`、`jceRunSingleCase`：为 10 组正缺陷样本补上期望命中的文件与行号区间断言，防止裁判靠蒙猜通过校准）；
  - `tools/cockpit-nav-eval.mjs:L61-L140`（`cneCommitToQuestion`、`retrieveFts`：在现有干净 Git commit 标题题库旁，增补模拟 Web 开发者真实习惯的「仅贴浏览器报错栈 / 口语残缺短句」定位测试集，持续打磨 `runner/cockpit/cockpit-locate.mjs:L201-L246` 对口语与报错栈的召回率）。

## 第五部分：按收益排序的推荐施工批次（拿卡即干）

1. **第一批（Web 运行态闭环与编辑零失误 · 直接拉升中等模型前端成功率）**：落地 **`IDX-01`**（接通 `dg-deep-verify` 的 `dv-ui-live` + 弹窗清障）+ **`IDX-03`**（`dom-wiring-graph.mjs` 补齐 `fetch` 前后端路由与 CSS 耦合边 + `innerHTML` 拦截）+ **`IDX-04`**（四级缩进容错替换 + 括号体省略符拦截）。
2. **第二批（防越改越烂与注意力保鲜 · 根治多轮排错崩盘）**：落地 **`IDX-02`**（旧浏览器快照自动覆写）+ **`IDX-06`**（`mid-tier-web` 预算档 + 括号路径引号置顶防呆）+ **`IDX-07`**（语义死循环检测）+ **`IDX-08`**（劣化补丁自动回滚至最佳树快照）。
3. **第三批（真修复兜底与丝滑长程体验）**：落地 **`IDX-10`**（接通 `dg-deep-verify` 的 `ACH` 变异与 `catch` 节点 + `Fail-to-Pass` 基线回退验证）+ **`IDX-11`**（四分类经验记忆 + `check-citations` 读时毫秒级验活）+ **`IDX-12`** & **`IDX-13`**（中断自愈对账 + 裁判 `file:line` 首错定位）。
