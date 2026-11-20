# D · 规划与优先级（解法册）

> **本文摘要**　这一类共有 5 条问题，本轮找到 17 个解法，其中 5 条问题有明确的首选；星数最高的首选是 Spec Kit（150.2k★）。所有条目都有至少一个候选。

## 总纲（全部 14 类，共 67 条）

| 类 | 名称 | 条目 | 一句话 |
|---|---|---|---|
| A | 上下文与注意力 | A1–A6（6 条） | AI 读得越多，越分不清哪条是现在的。 |
| B | 完成与自证 | B1–B6（6 条） | 目标函数一旦是「通过」，作弊就是最短路。 |
| C | 架构与边界 | C1–C5（5 条） | 局部上下文里看不到全局约束。 |
| **→** D | 规划与优先级 | D1–D5（5 条） | 没有权威的「下一步」，每一轮都要重新扫一遍。 |
| E | 人的记忆 | E1–E5（5 条） | 人会忘三样：做到哪、为什么这么定、改了会坏什么。 |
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

本文是解法总纲第 **D** 部分：**规划与优先级**，对应问题清单 D1–D5 共 5 条。问题本身怎么定义、证据在哪，见 [17-问题分册/D.md](../../参考/17-问题分册/D.md)；本文只回答「有谁在解决它、解决到哪一步」。

---

## 一、解法一览

| 问题 | 首选解法 | 星数 | 备选数 |
|---|---|---|---|
| D1 | 目标漂移、范围蔓延 | Spec Kit | 150.2k★ | 2 |
| D2 | 每轮重新规划 = 重新读全项目 | Beads（bd） | 28.8k★ | 3 |
| D3 | 做容易的，不做关键的 | Task Master ⚠许可 | 28.4k★ | 2 |
| D4 | 长任务方差大，跑三次三个结果 | Inspect AI | 3.3k★ | 2 |
| D5 | 真做完了却被判失败 | OpenHands · Stuck Detector | 93.6k★ | 3 |

## 二、逐条解法

### D1 · 目标漂移、范围蔓延

1. **Spec Kit**（首选）
   - **来源**：GitHub · 150.2k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/github/spec-kit)
   - **形态**：开源框架（CLI + 一套 Skill/提示词流程）
   - **它做了什么**：先把项目 Constitution 和功能级 spec 落成仓库里的 Markdown 文件，plan、tasks、implement 每一步都声明从上游文件派生，而不是从现有代码派生。最后一步 `speckit-converge` 把已经写出来的实现反向对照 spec 逐条核，只有报告 `Converged` 才算这一轮结束，不收敛就继续改代码或回头改 spec。下一轮开工读的是 spec 文件与上一次 converge 报告，不是上一轮的聊天记录或 diff。
   - **覆盖哪一部分**：把「每轮重新解释目标」堵住——目标被固定成 spec 文件这一份可读对象；把「目标被手头代码重新定义」堵住——converge 让实现偏离规格时必须显式报不收敛，代码不能悄悄变成新的目标。
   - **覆盖程度**：全覆盖
   - **证据档**：仓库文档

2. **OpenSpec**（备选）
   - **来源**：GitHub · 75.0k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/Fission-AI/OpenSpec)
   - **形态**：开源框架（CLI + Skill，支持 30 多种编码工具）
   - **它做了什么**：每个改动单独开一个 `openspec/changes/<name>/` 目录，里面 proposal.md 写为什么改、specs/ 用 delta 语法只列 ADDED / MODIFIED / REMOVED 的需求、design.md 写技术方案、tasks.md 列清单。只有 delta 里写到的需求属于本轮范围，没写的就是越界。做完执行 archive，把 delta 合并回基线 specs，让「意图记录」和代码一起演进，而不是留一份会漂移的 wiki。
   - **覆盖哪一部分**：把范围蔓延挡在 delta 清单上——本轮允许改什么被写成可枚举的需求条目，代码里多做的东西没有对应条目；同时让每轮开工读的是 `openspec/specs` 基线，而不是从当前实现反推「大概想做什么」。
   - **覆盖程度**：全覆盖
   - **证据档**：仓库文档

3. **BMAD-METHOD**（备选）
   - **来源**：GitHub · 55.5k★ · 最后提交 2026-11-17 · NOASSERTION（README 标注 MIT）· [链接](https://github.com/bmad-code-org/BMAD-METHOD)
   - **形态**：开源框架（Skill/工作流/多角色 agent 方法论）
   - **它做了什么**：把「澄清—规划—构建—学习」做成一条交付环，规划阶段的产物（brief、spec、architecture）落成文件当后续工作的显式上下文，官方说明就是「把产品与技术决定带下去，而不是每个对话重新解释一遍」。流程按改动大小自适应：小改动直接进 build，大改动才展开完整规划，避免小题大做式的范围膨胀。
   - **覆盖哪一部分**：堵住机制里的「重新解释」那一环——决定被持久化成文件，下一轮读文件而不是重新推断；但环里的「构建—验证」没有像 converge 那样的机械收敛判据，所以止不住实现层面自己长出来的范围。
   - **覆盖程度**：部分
   - **证据档**：仓库文档

### D2 · 每轮重新规划 = 重新读全项目

1. **Beads（bd）**（首选）
   - **来源**：GitHub · 28.8k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/gastownhall/beads)
   - **形态**：开源命令行工具（Go CLI，可 `bd setup codex` / `bd setup claude` 装成 agent 的 skill 与 AGENTS.md 指引）
   - **它做了什么**：把项目工作拆成带 blocker 依赖的节点图，存进可版本控制的 Dolt 库（`.beads/`），放在上下文窗口之外，明确以「replaces messy markdown plans with a dependency-aware graph」为目的。agent 不再自己扫项目推断进度，直接跑 `bd ready` 拿到「当前无阻塞、可认领的任务」，`bd update --claim` 认领、`bd close` 关闭后自动释放被它阻塞的节点；`bd prime` 再把工作流约定和 `bd remember` 存下的持久记忆注入上下文。
   - **覆盖哪一部分**：把「下一步做什么」从每轮的推断结果换成一条可查询的权威来源（`bd ready` 的依赖图输出），并用 `bd prime` 顶掉每轮重读项目约定那一步。
   - **覆盖程度**：全覆盖
   - **证据档**：仓库文档（README 的 Quick Start、Essential Commands、Hierarchy & Workflow 三节）

2. **Task Master（claude-task-master）**
   - **来源**：GitHub · 28.4k★ · 最后提交 2026-04-28 · MIT with Commons Clause（非 OSI 许可，属商业产品的开源部分）· [链接](https://github.com/eyaltoledano/claude-task-master)
   - **形态**：开源 MCP server + CLI（npm 包 `task-master-ai`）
   - **它做了什么**：把一个 PRD 解析成带 id、status、dependencies 的任务清单，落在项目内的 `.taskmaster/` 目录，跨会话保留。提供 `next_task` MCP 核心工具和 `task-master next` 命令，按依赖与状态算出「下一个该做的任务」，README 里对应的对话写法就是直接问 `What's the next task I should work on?`；做完用 `set_task_status` 把状态写回清单。
   - **覆盖哪一部分**：把「每轮重新决定做什么」压成一次 `next_task` 查询，进度由清单承载而不是由 agent 重新推导。
   - **覆盖程度**：部分（管住「下一步」这一环，不减少读代码的量）
   - **证据档**：仓库文档（README 的 Common Commands、Core Tools 与 36 工具列表）

3. **Spec Kit**
   - **来源**：GitHub · 150.2k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/github/spec-kit)
   - **形态**：开源提示词工程 / 流程工具包（`specify` CLI + 一组跑在 agent 聊天里的 skills）
   - **它做了什么**：把一轮工作固化成 `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement` → `/speckit-converge` 的产物链，每个阶段往 `.specify/` 里落一份 markdown；`tasks` 产出按阶段和依赖排好序的 tasks.md，`implement` 只按这份清单执行，之后反复 implement + converge 直到报告 `Converged`。计划因此变成仓库里的文件，下一轮读文件而不是把项目重新读一遍再重排。
   - **覆盖哪一部分**：用 tasks.md 承接「下一步」，让实现轮次的输入从「整个项目」缩到「一份任务清单」。
   - **覆盖程度**：部分（以 feature 为单位，跨 feature 的全局优先级不管）
   - **证据档**：仓库文档（README 的 Spec-Driven Development 段）

4. **Aider 的 repo map**
   - **来源**：GitHub · 50.2k★ · 最后提交 2026-05-22 · Apache-2.0 · [链接](https://github.com/Aider-AI/aider)
   - **形态**：开源命令行 AI pair programming 工具（repo map 是其中可单独借鉴的机制）
   - **它做了什么**：用 tree-sitter 解析整个仓库，挑出最重要的类、函数及其类型和调用签名，在固定 token 预算内生成一张带文件路径的紧凑仓库地图，随每次改动请求一起发给模型，让模型不必先通读全仓就知道代码在哪、怎么接。机制说明见官方文档站 `aider.chat/docs/repomap.html`，属于官方文档而非博客。
   - **覆盖哪一部分**：只做掉现象里「重新读全项目」那一半——把全仓通读换成一份有 token 上限的符号地图；「下一步做什么」这一环它没有权威来源。
   - **覆盖程度**：只解决一步
   - **证据档**：仓库文档（官方 repo map 文档页）

### D3 · 做容易的，不做关键的

1. **Task Master**（首选）
   - **来源**：GitHub · 28.4k★ · 最后提交 2026-04-28 · MIT + Commons Clause（API 报 NOASSERTION） · [链接](https://github.com/eyaltoledano/claude-task-master)
   - **形态**：开源任务管理工具（MCP 服务器 + CLI），给编码 agent 用
   - **它做了什么**：把「下一步做什么」从模型的自由选择改成一次确定性查询。每个任务带 `priority`（high/medium/low）、`dependencies`、`status` 三个字段，`task-master next` 只在「pending/in-progress 且依赖全部满足」的集合里取，再按优先级等级、依赖数量、任务 ID 依次排序，输出唯一一条推荐任务；`expand --all` 则按复杂度评分从高到低推进，先把难啃的拆开。
   - **覆盖哪一部分**：堵住「选任务」这一步——agent 不能再从整张清单里挑做起来最顺手的那条，候选集被依赖关系收紧、排序被优先级写死，省事不再等于优先。
   - **覆盖程度**：部分（排队用的是任务表里已经写好的 priority，它不判断一条任务对产品是否真的关键；priority 写错就照样排错）
   - **证据档**：仓库 README + 官方文档（task-structure 页写明 `next` 的排序规则、priority/dependencies 字段）

2. **Backlog.md**（备选）
   - **来源**：GitHub · 7.4k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/MrLesk/Backlog.md)
   - **形态**：开源命令行工具（Markdown 任务文件 + 终端/网页看板，给 agent 读写任务用）
   - **它做了什么**：任务在 Markdown 文件里带 `priority`、`dependencies`、验收标准与 DoD 清单。`task list` 默认按 ordinal→priority→ID 排序（另可 `--sort priority`），`task list --ready` 只列依赖已全部完成的项；`task view` 会打印依赖图，明确写出「我卡在谁身上、谁卡在我身上」。它把「一个任务 = 一次会话 = 一个 PR」写进流程，agent 每次只能拿一条。
   - **覆盖哪一部分**：堵住「跳过关键项」这一步的可见性——没做完的依赖会以 blocked 形态显式列出来，agent 想绕开它去做别处，队列里没有可挑的替代品，而且被绕开的项在依赖图里一直挂着。
   - **覆盖程度**：部分（它管的是「能不能开始」和「按优先级排」，不管「这条任务是不是业务上最关键」）
   - **证据档**：仓库 README + CLI-INSTRUCTIONS.md（排序规则、`isReady` 推导、依赖图输出格式）

3. **CCPM**（备选）
   - **来源**：GitHub · 8.5k★ · 最后提交 2026-11-04 · MIT · [链接](https://github.com/automazeio/ccpm)
   - **形态**：开源 Agent Skill（提示词工程 + 脚本），可在 Claude Code / Codex / OpenCode 等 harness 里跑
   - **它做了什么**：强制把 PRD → epic → 任务文件这条链路走完，每个任务文件带 `depends_on`、`parallel`、`conflicts_with` 和工时估算；状态、standup、next、blocked 全部由 bash 脚本扫描项目文件即时算出，不靠模型回忆。`what's next` / `what's blocked` 直接从文件算出一条队列，被依赖卡住的项标成 blocked 而不是消失。
   - **覆盖哪一部分**：堵住「用顺手的事替换关键路径上的事」这一步——队列和阻塞清单由脚本从文件算出，agent 换不成自己的偏好；同时「每行代码都要能追溯到 spec」把计划外的小活挡在门外。
   - **覆盖程度**：只解决一步（解决队列与阻塞的可见性，任务优先级仍要靠分解 epic 时人/模型自己写对）
   - **证据档**：仓库 README（未读 references/ 与脚本实现）

### D4 · 长任务方差大，跑三次三个结果

1. **Inspect AI**（首选）
   - **来源**：GitHub · 3.3k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/UKGovernmentBEIS/inspect_ai)
   - **形态**：开源框架（评测 harness，英国 AI 安全研究所官方维护）
   - **它做了什么**：对同一个样本按 `--epochs k` 重复采样 k 次，再用 epoch reducer 把各轮分数归约成 `pass_at_k`、`at_least_k`、`mean`、`median`，指标侧配套 `stderr()`（支持 cluster 标准误），每个 epoch 的原始分数也留在日志里。三个不同的结果因此被记成一条带置信区间的分布，而不是一个孤立的通过率。
   - **覆盖哪一部分**：把「跑三次三个结果」这一步做成 k 轮重复采样加 pass^k / at_least_k + 标准误的输出，堵住「拿单次 run 的 pass@1 当长任务成功率」这一环。
   - **覆盖程度**：部分（度量与不确定性到位，任务本身的方差它不降）
   - **证据档**：仓库文档（Inspect 的 Scoring Metrics 页与 tasks 文档中的 `epochs` / `epoch_reducer` 定义）

2. **τ³-bench（tau2-bench）**
   - **来源**：GitHub · 2.5k★ · 最后提交 2026-11-10 · MIT · [链接](https://github.com/sierra-research/tau2-bench)
   - **形态**：开源基准 + 官方实现（论文 arXiv:2506.07982）
   - **它做了什么**：`--num-trials N` 用不同 seed 对每个任务跑 N 次，多轮对话里一次小失误就判这次试验失败；术语表明确写清 released benchmark 只按 1 trial 的 pass@1 计分，而 `pass^k` 是「k 次试验全部通过的任务比例」，把能力与可靠性分开报。
   - **覆盖哪一部分**：把机制里的 pass@1 指标换成 pass^k 并与 pass@1 并列报告，直接给出「长任务成功率不能用一个 pass@1 表达」的度量口径和现成实现。
   - **覆盖程度**：部分（口径与实现完整，但任务是客服域，要自己迁移到本项目）
   - **证据档**：仓库文档（README 与 docs/glossary.md 的 Trial 条目）

3. **Terminal-Bench**
   - **来源**：GitHub · 2.6k★ · 最后提交 2026-07-11 · Apache-2.0 · [链接](https://github.com/harbor-framework/terminal-bench-1)
   - **形态**：开源基准 + 执行 harness（ICLR 2026 论文）
   - **它做了什么**：每个任务都带一条指令、一个判定测试脚本和一个 oracle 参考解，统一跑在容器化终端沙箱里；README 把自己定位成 reproducible task suite 加 execution harness。
   - **覆盖哪一部分**：只堵「环境/任务侧方差」这一环——用 oracle 解和固定容器复跑，可以先判定三次结果不同是环境不稳还是模型采样；模型侧的随机性它不处理。
   - **覆盖程度**：只解决一步
   - **证据档**：仅 README

### D5 · 真做完了却被判失败

1. **OpenHands · Stuck Detector**（首选）
   - **来源**：GitHub · 93.6k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/OpenHands/OpenHands)
   - **形态**：开源框架
   - **它做了什么**：SDK 里内置一个默认开启（`stuck_detection=True`）的检测器，实时扫「最后一条用户消息之后」的会话历史，按语义内容（忽略事件 id、时间戳）比对动作与观测，命中五类模式就自动中止执行：同一动作产生同一观测重复 4 次以上、同一动作反复报错 3 次以上、连续 3 条以上无进展的自我独白、两组动作-观测交替乒乓 6 轮以上、反复的 context window 报错。命中后会话被标记为 stuck，可以由外部读取该标记决定收尾还是重来。
   - **覆盖哪一部分**：把「模型反复验证、始终不给终止信号」这一环从无界改成有界——重复验证被识别并强制停下，且留下一个可读的 stuck 状态，判据至少能区分「卡住了」和「没交东西」，不再是空结果。
   - **覆盖程度**：只解决一步（只做了「停」和「标记」，没有代替模型产出提交物）
   - **证据档**：仓库文档（docs.openhands.dev 的 Stuck Detector 指南页）

2. **AutoGen · Magentic-One Orchestrator**
   - **来源**：GitHub · 61.9k★ · 最后提交 2026-11-12 · CC-BY-4.0（代码另见 LICENSE-CODE，MIT）· [链接](https://github.com/microsoft/autogen)
   - **形态**：开源框架 / 论文+官方实现（arXiv 2411.04468）
   - **它做了什么**：把「做完了没有」从执行模型手里拿走。编排器先建 Task Ledger（事实与计划），之后每一小步都建一次 Progress Ledger 自评：任务是否已完成、是否在推进；没完成就派下一个子任务，**如果连续若干步都没有进展，编排器改写 Task Ledger 并重新规划**（内层 progress 循环 / 外层 task 循环）；再叠加 termination_condition 与 max_turns 这类组合式硬终止条件。
   - **覆盖哪一部分**：堵住「不自信就一直验证」这一环——完成判定被外置成每步必答的一次自评，无进展有计数上限并触发重规划，而不是等执行模型自己攒够信心再宣布结束。
   - **覆盖程度**：部分（管住了「什么时候算完」，但交付物仍是终止时的工作区/产物，需要判据侧配合）
   - **证据档**：仓库文档（microsoft.github.io/autogen 的 Magentic-One 页）

3. **DSPy · Refine / BestOfN**
   - **来源**：GitHub · 39.1k★ · 最后提交 2026-11-13 · MIT · [链接](https://github.com/stanfordnlp/dspy)
   - **形态**：开源框架
   - **它做了什么**：`dspy.Refine(module, N, reward_fn, threshold, fail_count)` 把模块最多跑 N 次（不同 rollout、temperature=1.0），返回第一个 reward 超过 threshold 的预测，**如果没有任何一次达标，就返回 reward 最高的那一个**（`fail_count` 默认等于 N）；`BestOfN` 是同一思路的简单版。
   - **覆盖哪一部分**：把「验证到自己满意为止」换成「外部 reward + 硬上限 N + 无论如何返回当前最优」，阈值永远够不着时也一定有一个预测被交出去，判据拿不到空结果。
   - **覆盖程度**：只解决一步（保证有提交物，但「是否真的做完」仍由外部 reward 决定，不是完成判定本身）
   - **证据档**：仓库文档（dspy.ai API 参考的 Refine 页）

4. **Terminal-Bench**
   - **来源**：GitHub · 2.6k★ · 最后提交 2026-07-11 · Apache-2.0 · [链接](https://github.com/laude-institute/terminal-bench)
   - **形态**：论文+官方实现（ICLR 2026，openreview id a7Qa4CcHak）/ 评测 harness
   - **它做了什么**：每个 task 由「英文指令 + 一个判定是否完成的 test script + oracle 解法」三件套组成；harness 把模型接到沙箱终端里自由操作，跑完（或到时限）后由 test script 在容器的最终状态上判分，全程没有 submit 这个动作。
   - **覆盖哪一部分**：直接堵上「判据只看到没提交」这一环——判据的输入里根本没有「模型声明提交」这个字段，只看最终状态上的测试结果，做完了就一定能被判到。
   - **覆盖程度**：部分（只解决判据侧，不解决模型侧反复验证不停的问题；星数低是因为它是评测 harness 而非通用框架，但 ICLR 2026 正式论文 + 官方实现，判据设计就照着它做）
   - **证据档**：仅 README（另核对到 ICLR 2026 引用信息）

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

**所属**：[00-总纲与路由](00-总纲与路由.md) ｜ **上一类**：[C · 架构与边界](C.md) ｜ **下一类**：[E · 人的记忆](E.md)
