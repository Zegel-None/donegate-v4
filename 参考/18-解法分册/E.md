# E · 人的记忆（解法册）

> **本文摘要**　这一类共有 5 条问题，本轮找到 19 个解法，其中 5 条问题有明确的首选；星数最高的首选是 spec-kit（150.2k★）。所有条目都有至少一个候选。

## 总纲（全部 14 类，共 67 条）

| 类 | 名称 | 条目 | 一句话 |
|---|---|---|---|
| A | 上下文与注意力 | A1–A6（6 条） | AI 读得越多，越分不清哪条是现在的。 |
| B | 完成与自证 | B1–B6（6 条） | 目标函数一旦是「通过」，作弊就是最短路。 |
| C | 架构与边界 | C1–C5（5 条） | 局部上下文里看不到全局约束。 |
| D | 规划与优先级 | D1–D5（5 条） | 没有权威的「下一步」，每一轮都要重新扫一遍。 |
| **→** E | 人的记忆 | E1–E5（5 条） | 人会忘三样：做到哪、为什么这么定、改了会坏什么。 |
| F | 信任与审阅 | F1–F6（6 条） | AI 把产量翻倍，等于把审阅密度减半。 |
| G | 人的能力 | G1–G4（4 条） | 认知卸载绕过了费力练习，而能力正是靠费力练习建立的。 |
| H | 协作断层 | H1–H5（5 条） | 人说的「能跑」和机器要的「可测」不是一回事。 |
| I | 机制层 | I1–I6（6 条） | 所有记录型解法都会腐坏，唯一不腐坏的是能从当前代码重算的东西。 |
| J | 验证地平线 | J1–J4（4 条） | 判据会饱和，还会被教出规避策略。 |
| K | 测量效度 | K1–K4（4 条） | 尺子本身会过期。 |
| L | 交付与生命周期 | L1–L4（4 条） | 技术完成不等于可被接收。 |
| M | 供应链与生态 | M1–M3（3 条） | 代码之外的攻击面：包、规则文件、维护激励。 |
| N | 意图与授权 | N1–N4（4 条） | 审批的粒度可能从一开始就错了。 |

## 本文覆盖总纲的哪一部分

本文是解法总纲第 **E** 部分：**人的记忆**，对应问题清单 E1–E5 共 5 条。问题本身怎么定义、证据在哪，见 [17-问题分册/E.md](../../参考/17-问题分册/E.md)；本文只回答「有谁在解决它、解决到哪一步」。

---

## 一、解法一览

| 问题 | 首选解法 | 星数 | 备选数 |
|---|---|---|---|
| E1 | 忘了做到哪 | claude-mem | 117.8k★ | 3 |
| E2 | 忘了为什么这么定 | OpenSpec | 75.0k★ | 3 |
| E3 | 忘了影响面 | Serena ⚠许可 | 31.5k★ | 2 |
| E4 | 忘了验收标准 | spec-kit | 150.2k★ | 3 |
| E5 | 交接要重讲半小时 | GitHub Spec Kit | 150.2k★ | 3 |

## 二、逐条解法

### E1 · 忘了做到哪

1. **claude-mem**（首选）
   - **来源**：GitHub · 117.8k★ · 最后提交 2026-11-17 · Apache-2.0 · [链接](https://github.com/thedotmack/claude-mem)
   - **形态**：开源插件（agent 生命周期挂钩 + 本地 worker + SQLite）
   - **它做了什么**：在宿主的 SessionStart / PreToolUse / PostToolUse / Stop 等事件上挂钩子，把每次工具调用（读了什么、改了哪些文件、跑了什么命令）交给本地 worker 压缩成一条 observation 存进 SQLite（Chroma 做语义检索）。下一次会话开始时，自动注入一份「这个项目相关的 observation 摘要索引」，需要细节时再按 id 取全文；安装完即生效，不依赖 agent 主动写笔记。
   - **覆盖哪一部分**：把「记忆靠人/模型事后补记」这一步删掉了——记忆是文件操作本身的副产物，所以文件被改的那一刻记忆就已经写下，不存在「文件改了、记忆还停在旧版本」的时间窗；同时补上了「下次开工先知道上次干到哪」这一环。
   - **覆盖程度**：部分（解决自动同步与断点回想，但不管任务优先级/依赖，也不校验旧记忆与代码是否已冲突）
   - **证据档**：仓库文档（README 的 Hooks Architecture、Database 章节）

2. **beads**（备选）
   - **来源**：GitHub · 28.8k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/gastownhall/beads)
   - **形态**：开源命令行工具（Go 写的图数据库 issue tracker，Dolt 存储 + MCP/agent 集成）
   - **它做了什么**：把「做到哪」从 markdown 计划搬进一张带依赖边的任务图，`bd ready` 直接算出当前没有阻塞、可以认领的活，`bd update --claim` 标记自己在做，`bd close` 完成后自动释放阻塞者；`bd show --current` 按执行者查「我正在做的那一条」；`bd prime` 把工作流上下文和 `bd remember` 存下的项目事实重新注入会话。
   - **覆盖哪一部分**：堵住「进度只存在于会话上下文里」这一环——当前位置是查询出来的（ready / current），不是回忆出来的；数据随仓库提交与推送走，和代码同源同版本，旧状态不会单独飘在外面。
   - **覆盖程度**：部分（解决进度状态的持久化与「下一步该干什么」，但进度仍需 agent 主动 claim/close，不检测代码与任务描述是否已不一致）
   - **证据档**：仓库文档（README 的命令表与 compaction 说明）

3. **Spec Kit**（备选）
   - **来源**：GitHub · 150.2k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/github/spec-kit)
   - **形态**：开源流程工具包（CLI + 可安装的 agent 命令/技能模板）
   - **它做了什么**：把一次改动拆成 constitution → specify → plan → tasks → implement 的产物链，全部落在仓库里的文件上；`/speckit-implement` 之后必须跑 `/speckit-converge`，反复「实现—收敛」直到 converge 报告 `Converged`，即把文档所述的完成度与实际代码对齐后再收工。
   - **覆盖哪一部分**：专门补「记忆不随文件同步更新」会造成的后果那一步——用一个显式的收敛检查去比文档进度和代码现状，不一致就继续做，而不是让 agent 拿着一份过期的任务清单宣布完工。
   - **覆盖程度**：只解决一步（只做漂移检测/收敛这一段，任务状态的日常维护仍靠 markdown 清单）
   - **证据档**：仅 README（SDD 章节给出 implement ↔ converge 循环，收敛判据细节未在 README 展开）

4. **OpenSpec**（备选）
   - **来源**：GitHub · 75.0k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/Fission-AI/OpenSpec)
   - **形态**：开源命令行工具 + 提示词工程（每个变更一套 proposal / specs / design / tasks 文件）
   - **它做了什么**：每个变更在 `openspec/changes/<name>/` 下建一个目录，`tasks.md` 是实现清单；`/openspec-apply-change` 边做边勾掉 1.1、1.2 这类条目，全部勾完才算完成，随后 `/openspec-archive-change` 归档并把增量并回 `openspec/specs/`；`openspec list` 随时列出在飞的变更。
   - **覆盖哪一部分**：把「做到哪」变成仓库里一份逐条可勾的清单，每完成一步就落一次盘，续接时读清单即可，不再依赖上一轮会话的上下文；归档动作顺带强制「做完才许收尾」。
   - **覆盖程度**：部分（进度记账扎实，但不校验清单与代码实际状态是否已漂移）
   - **证据档**：仅 README（工作流示例与 specs 结构）

### E2 · 忘了为什么这么定

1. **OpenSpec**（首选）
   - **来源**：GitHub · 75.0k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/Fission-AI/OpenSpec)
   - **形态**：开源框架 + Skill（向 30 多个编码助手注入同名技能）
   - **它做了什么**：`openspec init` 在仓库里建 `openspec/` 目录；每次动工先生成 `changes/<名字>/` 文件夹，README 明写其中的 `proposal.md` 记「why we're doing this, what's changing」，另有 `specs/`（需求与场景）、`design.md`（技术方案）、`tasks.md`（实现清单）。改完用 archive 把整个文件夹移进 `changes/archive/<日期>-<名字>/` 并更新 specs，于是每次「为什么这么改」都是随 git 走的 Markdown，而不是留在会话里。
   - **覆盖哪一部分**：把「为什么这么改」从聊天里搬成仓库里的 proposal.md 并连历史变更一起归档，堵住「决策只剩会话、代码旁没有落点」这一环。
   - **覆盖程度**：部分（给了落盘位置和变更留档，但不会把已完成的历史聊天自动补写成决定）
   - **证据档**：仓库文档

2. **Spec Kit**
   - **来源**：GitHub · 150.2k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/github/spec-kit)
   - **形态**：开源框架 / Skill（GitHub 官方发布）
   - **它做了什么**：`/speckit-constitution` 先定项目原则，再依次跑 `/speckit-specify`、`/speckit-plan`、`/speckit-tasks`，把规格、技术选型与约束、任务拆解写成 `.specify/` 下的 Markdown 随代码入库；可选的 assess 扩展产出带 go / needs-clarification / kill 结论的 `decision.md`，bug 扩展留评估与验证报告。
   - **覆盖哪一部分**：让「选了什么方案、受哪些约束、为什么停」变成仓库里的 plan 与 decision.md，堵住「决定只在对话里、事后无人可查」这一步；但「被否掉的选项及其理由」核心模板不强制，需要自己改模板。
   - **覆盖程度**：部分
   - **证据档**：仓库文档

3. **MADR（Markdown Architectural Decision Records）**
   - **来源**：GitHub · 2.6k★ · 最后提交 2026-11-13 · MIT OR CC0-1.0（仓库声明，API 报 NOASSERTION）· [链接](https://github.com/adr/madr)
   - **形态**：提示词工程 / 模板标准（配套 ZEUS 2018 论文 *Markdown Architectural Decision Records: Format and Tool Support*）
   - **它做了什么**：提供一套 ADR 模板，强制填 Context and Problem Statement、Decision Drivers、Considered Options、`Decision Outcome`（Chosen option … because …）、Consequences（Good/Bad because）、Confirmation；模板拷进 `docs/decisions`，与代码同仓同版本。
   - **覆盖哪一部分**：规定一条决定必须同时写下候选方案和被选中的理由，把「为什么」固化成可检索的固定字段；但它不负责从聊天里把决定捞出来，靠人或 AI 照着填。
   - **覆盖程度**：只解决一步
   - **证据档**：仓库文档（README 与模板文件）

4. **SpecStory**
   - **来源**：GitHub · 1.4k★ · 最后提交 2026-11-17 · Apache-2.0 · [链接](https://github.com/specstoryai/getspecstory)
   - **形态**：开源命令行工具（CLI 开源，IDE 扩展闭源）
   - **它做了什么**：`specstory run <agent>` 包住 Claude Code、Codex、Copilot 等终端 agent，把每次会话自动写成 Markdown 落到项目的 `.specstory/history/`，`specstory sync` 可把历史会话补渲染成文件；本地优先，搜索与跨机检索走可选的云端。
   - **覆盖哪一部分**：直接做掉「决策写在聊天记录里」这一步——会话原文随仓库一起提交、可 grep，但存的是原始对话而非提炼后的决定，仍要人从中挑。
   - **覆盖程度**：只解决一步
   - **证据档**：仓库文档

### E3 · 忘了影响面

1. **Serena**（首选）
   - **来源**：GitHub · 31.5k★ · 最后提交 2026-11-15 · MIT（SolidLSP 子模块）/ GPL-3.0-or-later（主程序，故 GitHub 识别为 Other） · [链接](https://github.com/oraios/serena)
   - **形态**：开源框架（MCP 服务器，把 IDE 能力包成代理可调工具）
   - **它做了什么**：以语言服务器（LSP，40+ 语言）或 JetBrains 插件为后端，把符号级操作做成一组 MCP 工具：`find_symbol` 定位符号、`find_referencing_symbols` 列出所有引用该符号的位置、`find_implementations` 找实现、`find_declaration` 找声明，rename 只改符号并同步所有引用点。代理在动手前想知道「还有谁在用这个东西」，调一次工具就拿到引用点清单，不必凭上下文回忆「这段应该没人用」。纯语言服务器后端不需要仓库可构建。
   - **覆盖哪一部分**：把「改了 A 会不会坏 B」的第一步——「用到 A 的地方在哪」——变成一次现算的符号引用查询，让「应该没影响」这句话没有落脚点：引用点要么被逐条列出来，要么就是真的查不到。
   - **覆盖程度**：部分（只到符号引用层；不告诉你哪些测试/构建目标会挂，也不判断这些引用点是否真会被新行为破坏）
   - **证据档**：仓库文档

2. **Nx**（备选）
   - **来源**：GitHub · 29.5k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/nrwl/nx)
   - **形态**：开源框架（monorepo 工具链，含 project graph 与受影响任务计算）
   - **它做了什么**：维护一张工作区级的 project graph，把项目之间的文件级 import/依赖连成边；`nx affected -t test -t build` 先用 git diff 取 base..head 之间改动过的文件，再沿图反查受影响的项目，只对这些项目跑任务；`nx graph --affected` 把同一份受影响集合画出来，`--files` 允许直接喂一批变动文件。受影响集合每次都由当前图与当前 diff 重算，不沿用上一轮留下的判断。
   - **覆盖哪一部分**：把「改了 A 会波及哪些 B」从一句记忆变成一条命令的输出：给定 diff，「受影响的构建与测试目标清单」是算出来的，而不是回忆出来的。
   - **覆盖程度**：部分（粒度到项目/任务，不到函数；且只适用于已接入 Nx 的工作区，算出来的是「依赖方向上会被触发」，不等于「一定会坏」）
   - **证据档**：仓库文档

3. **Bazel**（备选）
   - **来源**：GitHub · 26.1k★ · 最后提交 2026-11-17 · Apache-2.0 · [链接](https://github.com/bazelbuild/bazel)
   - **形态**：开源框架（构建系统，query 语言是其文档化的一部分）
   - **它做了什么**：`bazel query 'rdeps(//..., //pkg:target)'` 求某个 target 的反向依赖传递闭包，即所有直接或间接依赖它的 target；`allrdeps`、`same_pkg_direct_rdeps` 是同族变体，`somepath` 还能给出「为什么这条依赖路径存在」的证据链。构建图本身就是仓库的事实来源，改了哪个 target，受影响的 target 集合就能立刻重新枚举出来。
   - **覆盖哪一部分**：给出「影响面」最接近形式定义的那一步——反向依赖的传递闭包。改动目标确定后，受影响集合是一个可枚举的有限集，可以直接当测试与评审清单用。
   - **覆盖程度**：部分（target 粒度；前提是仓库本身用 Bazel 构建；只覆盖「谁会被重新构建」，不覆盖语义层面的行为破坏）
   - **证据档**：仓库文档

### E4 · 忘了验收标准

1. **spec-kit**（首选）
   - **来源**：GitHub · 150.2k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/github/spec-kit)
   - **形态**：开源框架 + 提示词工程（Slash 命令与模板）
   - **它做了什么**：把「做一个功能」固化成 constitution → specify → clarify → plan → tasks 的命令序列。`templates/spec-template.md` 里 “User Scenarios & Testing” 是 mandatory，每条用户故事必须写 P1/P2/P3 优先级、Independent Test 判据和 Given/When/Then 形式的 Acceptance Scenarios；`/speckit-clarify` 专门针对规格里没说清的地方提最多 5 个问题，并把答复直接编码回 spec.md 的 Clarifications 段。产物落成仓库里的 `specs/<分支>/spec.md`。
   - **覆盖哪一部分**：把「口头说好的验收标准」在写代码之前强制写成仓库里的 spec.md 文件（含验收场景与独立测试判据），并让事后追问澄清也有落点——直接堵住「口头约定不入库」这一步。
   - **覆盖程度**：部分
   - **证据档**：仓库文档

2. **OpenSpec**（备选）
   - **来源**：GitHub · 75.0k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/Fission-AI/OpenSpec)
   - **形态**：开源 CLI + 提示词工程（Skills / Slash 命令）
   - **它做了什么**：在仓库里维护 `openspec/`：`specs/` 存以 `### Requirement` + `#### Scenario`（WHEN/THEN）写成的当前事实规格，`changes/<id>/` 存提案、design.md、tasks.md 和规格增量（ADDED/MODIFIED/REMOVED Requirements）。变更做完后 archive 归档，并把增量合并回 `specs/`；另有 validate 与 verify-change 按规格逐条核对实现有没有兑现。
   - **覆盖哪一部分**：让验收标准不止写一次，而是作为仓库内唯一事实源被增量修改、归档与校验——堵住「验收标准写完就散、下次谁也不知道现在到底算不算通过」。
   - **覆盖程度**：部分
   - **证据档**：仓库文档

3. **Cucumber（cucumber-js）**（备选）
   - **来源**：GitHub · 5.4k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/cucumber/cucumber-js)
   - **形态**：开源测试框架（BDD / Gherkin）
   - **它做了什么**：把 Given/When/Then 写成的 `.feature` 文件当验收标准放进仓库，用 step definitions 绑到实现，跑一次就知道每条场景是否成立。场景与实现同仓同版本，只改实现不改场景，CI 就红。
   - **覆盖哪一部分**：把验收标准从「人记得的约定」变成每次 CI 都要复跑的可执行断言，标准即使被忘掉也会以红灯形式重新出现——补上「验收」那一步的校验，不解决由谁写、怎么谈成。
   - **覆盖程度**：只解决一步
   - **证据档**：仓库文档

4. **adr-tools**（备选·已停更）
   - **来源**：GitHub · 5.8k★ · 最后提交 2024-04-25 · 许可未识别（NOASSERTION）· [链接](https://github.com/npryce/adr-tools)
   - **形态**：命令行工具
   - **它做了什么**：`adr init` 在 `doc/adr/` 下建决策日志，`adr new "标题"` 生成带编号的 Markdown 决策记录，`adr new -s <N>` 用新记录显式取代旧记录，取代关系写进正文而不是偷偷改掉。最后提交已超过 18 个月，按已停更计。
   - **覆盖哪一部分**：给当场口头谈定的事一个仓库内的落点与编号，逼后来的人走「显式取代」而不是重谈一遍——堵住「谈完就散」；但它只记决策正文，不结构化验收标准，所以只是部分覆盖。
   - **覆盖程度**：只解决一步
   - **证据档**：仓库文档

### E5 · 交接要重讲半小时

1. **GitHub Spec Kit**（首选）
   - **来源**：GitHub · 150.2k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/github/spec-kit)
   - **形态**：开源工具包（CLI + 提示词/命令模板）
   - **它做了什么**：把「要做什么、为什么这么做、怎么验收」逐步固化成仓库里版本化的产物：`constitution` 定原则、`spec.md` 定需求、`plan.md` 定技术取舍、`tasks.md` 定任务、bug 修复与立项评估各自落 `decision.md` / 报告，最后一步的 handoff summary 直接从 `decision.md` 传给下一阶段。这些文件跟代码一起进版本库，可 diff、可回看。
   - **覆盖哪一部分**：把「只在人脑子里」的需求、取舍与验证结论变成仓库里可读、可追溯的文档，接手的人先读文档而不是听原负责人复述。
   - **覆盖程度**：部分
   - **证据档**：仓库文档（README 与 github.github.io/spec-kit 文档）

2. **Cline Memory Bank**
   - **来源**：GitHub · 71.7k★ · 最后提交 2026-11-17 · Apache-2.0 · [链接](https://github.com/cline/cline)
   - **形态**：开源 IDE Agent（Memory Bank 为其官方文档化的方法论 + 规则文件）
   - **它做了什么**：用固定结构的 `memory-bank/` 目录承载项目状态：`projectbrief.md`（基础）、`productContext.md`（为什么做）、`systemPatterns.md`（架构与模式）、`techContext.md`（技术栈与启动方式）、`activeContext.md`（当前焦点）、`progress.md`（进度与里程碑）。规则要求每次会话开始先读这批文件、有变化就回写，文档明确说这是把「无状态助手」变成能跨会话延续的协作方。
   - **覆盖哪一部分**：专治「当前做到哪、下一步是什么、为什么这样定」这一段——把它从人脑搬进 `activeContext.md` 与 `progress.md`，接手者读文件即可恢复，不必让原负责人从头讲。
   - **覆盖程度**：部分
   - **证据档**：仓库文档（docs.cline.bot 的 Memory Bank 页）

3. **Serena**
   - **来源**：GitHub · 31.5k★ · 最后提交 2026-11-15 · GPL-3.0-or-later（分组件，SolidLSP 为 MIT；API 返回 NOASSERTION）· [链接](https://github.com/oraios/serena)
   - **形态**：开源 MCP 工具服务器（含记忆子系统）
   - **它做了什么**：除符号级代码检索与重构外，提供 `write_memory` / `read_memory` / `list_memories` / `edit_memory` 等工具，把「这个项目里以后还会用到」的知识按主题写成 md 记忆文件，工具描述写明是给未来任务用的、名字要有意义、可用 `/` 分组。README 说这套记忆系统就是为「知识要跨会话、跨用户、跨项目共享」而存在，并可与 `AGENTS.md` 并用。
   - **覆盖哪一部分**：解决了「口头交接的知识没有落脚处」这一环——把踩过的坑、跑起来的命令、项目约定写成仓库内可按主题检索的 md，接手的人（或下一个会话的 agent）直接读记忆而不是等人讲。
   - **覆盖程度**：只解决一步（只提供记忆的载体与读写工具，不规定「谁在什么时候必须写、写哪些条目」）
   - **证据档**：仓库文档（README 与 oraios.github.io/serena 工具文档）

4. **Basic Memory**
   - **来源**：GitHub · 4.6k★ · 最后提交 2026-11-16 · AGPL-3.0 · [链接](https://github.com/basicmachines-co/basic-memory)
   - **形态**：开源 MCP 服务（另有商业云版本）
   - **它做了什么**：知识以纯 Markdown 文件落在本地磁盘，人和 AI 双向读写同一批文件（`Observations` + `Relations` 的极简语法），MCP 提供写入、读取、语义检索、知识图谱遍历；配套的 Claude Code 插件在会话开始时给 briefing、在上下文压缩前做 checkpoint，让「上次到哪、定了什么」在开场就被灌回去。
   - **覆盖哪一部分**：堵住「交接靠人开口」这一环——会话/接手开始时自动把上次的状态与结论回灌，省掉开场那半小时复述；且人类手改的笔记与 AI 写的是同一份文件，不会出现两套说法。
   - **覆盖程度**：部分
   - **证据档**：仅 README

## 三、没找到合格解法的条目

本类没有空缺，每条问题都至少有一个候选。

## 四、判定边界：这些解法真的解决了问题吗

- **「覆盖程度」是搜的人读完文档后的判断，不是实测**：标「全覆盖」意味着那个项目声称并且看起来把整条问题处理掉了，不等于它在你的项目里也有效。
- **「首选」的排序规则**：先看它把这条问题解决到哪一步（全覆盖 > 部分 > 只解决一步），同档再看星数。所以会出现「首选 270★、备选 1.4k★」的情况——备选星数高但只解决检出、不解决机制。表里带 ⚠低星 的就是这类，自己判断要不要换。
- **⚠ 标记的含义**：⚠低星 = 首选不足一千星；⚠许可 = 许可证非宽松（GPL/AGPL/NC）或识别不出；⚠停更 = 归档或超过 18 个月没提交。三个标记都不阻止采用，只是提示你要多看一眼。
- **星数只说明有多少人关注，不说明它对这个问题的效果**：一个 40k★ 的通用框架，可能只在某个角落顺手做了这件事；一个 800★ 的专用工具，可能正中要害。所以每条都要求写「覆盖哪一部分」，看那句话比看星数有用。
- **跨类重复是正常的**：同一个项目可能同时出现在 A、B、F 三份文档里，本轮不去重。判断它到底强在哪一类，看它在那一类里写的「覆盖哪一部分」是否具体。

## 五、本文没解决的

- 没有任何一条做过实测：本轮只读文档与论文，没有把任何项目装起来跑过。
- 「首选」按覆盖面与星数排，不按效果排。真正选型时要看它是否适配本项目的约束（例如是否必须联网、是否绑定某个模型厂商）。
- 有些问题的解法是「换一种做法」而不是「加一个工具」，这类解法在解法册里表现为「没有对应项目」，容易被误读成无人解决。

---

**所属**：[00-总纲与路由](00-总纲与路由.md) ｜ **上一类**：[D · 规划与优先级](D.md) ｜ **下一类**：[F · 信任与审阅](F.md)
