# 2026-11-21-07 · 战略锁定 DeepSeek Harness Web UI 生态、原生引用胶囊夺舍与 Windows 优先适配

关联基线哈希：`INTENT.md`=`995167cb37e9`，`CONSTRAINTS.md`=`96e21a86c20f`。

## 当时的问题

随着完结门（DoneGate V4）演进出无界无限画布（100 步 `Ctrl+Z` 撤销重做）与可视化开发流编排能力，若继续分散精力兼容多款第三方宿主（Claude Code、Cursor、Codex、Windsurf 等）或自建独立右侧聊天面板，会同时撞上四项架构与体验瓶颈：
1. **画布内置假聊天栏与宿主能力重叠**：工作台自带的右侧「会话常驻子代理」面板既挤占画布可视面积，又无法直接复用 DeepSeek Harness（`DSH` `0.2.2-rc.5`）原生的 `subagent` 并发派工、权限控制与右栏文档/Diff 预览，还容易诱导用户产生「绕过主调度直接同十几个工兵闲聊」的认知漂移。
2. **全屏替换会弄丢原生输入框**：若通过左侧栏 `sidebar.panellist` 注册 `main` 面板直接接管整个中栏，会把 DSH 底部的原生富文本输入框（`InputBar`）一并销毁，迫使完结门重复造轮子。
3. **多元素指代与输出噪音矛盾**：用户希望像在 DSH 对话中「刷蓝文字弹出引用」一样，把多张卡片、连线甚至界面按钮累加进底部输入框一次性发给主对话（Super Agent）；同时，常规 Agent 动辄数百字的总结在无限画布上会遮挡连线，而仅回复「改好啦」三个字又违背完结门防自欺原则（`INV-01`）。
4. **跨平台开发与 Windows 落地温差**：远端研发环境为 Linux，但目标主力运行环境为 Windows（`win32`，无管理员权限、反斜杠路径、`pwsh-sandbox` 沙箱、PowerShell/CMD 编码差异），且插件包必须严格符合 DSH 官方「创造模式」（`cordis` 预设内 `dsh-doc` 技能）规范。

## 可选方案

- **方案 A（维持多宿主公约数 Markdown 技能 + 画布右侧独立聊天窗）**：只靠提示词兼容各家 CLI/IDE。无法嵌入 DSH Web 三分屏，也无法共享原生引用胶囊与子代理状态流。
- **方案 B（注册 DSH `main` 面板全屏接管并自绘底部输入框）**：放弃 DSH 原生 `InputBar`，自行维护一套简化版输入框与消息流。开发维护负担重，且丢失 `/` 指令、`@` 引用与模型权限切换控件。
- **方案 C（战略绑定 DSH Web UI 生态：遵循 `dsh-doc` 规范构建 `@local/dsh-donegate` 插件包，`conversation.view` 仅夺舍消息记录区 + 复用 `inputActions.insertQuote` 蓝色行内引用累加 + 三层零废话输出路由 + Windows `win32` 优先适配）**：剔除多宿主历史兼容分叉，聚焦 `dsh web`（不做桌面端）；主会话担任不直接写业务文件的 Super Agent（`dsh-donegate-router`），派发隔离工兵（`dsh-donegate-worker`）与只读盲审官（`dsh-donegate-judge`）按确定性工作流跑门禁；画布内仅展示 `<=12` 字微章、点击外部自动收起的 `💡` 解释浮窗与两行确定性验真微卡（联动右栏 `sidebarRight.openResource` 与单步撤销），输入框正上方挂载 `conversation.input.dock` 悬停展开/移开折叠回执扁条与追问拍板栏。

## 选了哪个

选 **方案 C**，在 `runner/dsh/` 与 `runner/atlas/` 正式落盘 `@local/dsh-donegate` Web 插件包及 `install-dsh-web.cmd` 一键装配脚本，并清理旧版多宿主兼容包袱。

## 为什么

1. **精准夺舍消息区且零破坏保留原生底座**：挂载 `conversation.view`（`id: 'donegate'`）与 `conversation.input.left` 快捷入口后，仅替换红框减绿框的对话输出区，100% 保留 DSH 原生底部输入框、顶部后台任务胶囊与右侧源码预览栏。
2. **原生蓝色引用胶囊无限累加**：通过 `inputActions.insertQuote(text, summary)` 将卡片、组合框、连线与界面按钮（支持 `❝ 引用` 工具钮与 `Alt+单击`）编码为可读短标签与后台 `[DG-TARGET]` 契约路径元数据，一次输入即可精准编排多处改动。
3. **三层零废话输出兼顾清爽与防伪**：既消灭长篇累牍的汇报废话，又用退出码 `0/1/2/3`、改动行数与右栏 Diff 直达按钮替代口头自评「改好啦」；无目标全局消息与离屏追问统一收拢至输入框正上方的悬停折叠扁条（附 `🎯 飞去节点`）。
4. **100% 遵循 `dsh-doc` 规范与 Windows 免编译直装**：完整配备 `locale/zh.json`、`locale/en.json`、`icon.svg`（36×36 纯路径几何）、`docs/DETAIL*.md`、`docs/preview.svg` 与 `engines.dsh: "^0.2.2-alpha.2"`；`!!js process.platform === 'win32'` 自动切换 `pwsh-sandbox`，`toSafeFileUrl` 与 CRLF `install-dsh-web.cmd` 确保在含空格或中文路径的 Windows 环境免编译运行。

## 什么条件下翻案

1. 若后续 DSH 升级 `0.3.x` 调整客户端插槽协议或 `QuoteSummary` 签名，按 `references/dsh-version.md` 同步更新 `engines.dsh` 与 `runner/dsh/client-bundle-gen.mjs`。
2. 若未来 DSH 原生开放画布内联工作流引擎 API，可将 `runner/dsh/workflow-runner.mjs` 的状态机直接对接宿主原生执行图，保留 `mortar_gate` 四值退出码裁决边界不变。
