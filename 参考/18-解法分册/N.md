# N · 意图与授权（解法册）

> **本文摘要**　这一类共有 4 条问题，本轮找到 12 个解法，其中 4 条问题有明确的首选；星数最高的首选是 Spec Kit（150190★）。所有条目都有至少一个候选。

## 总纲（全部 14 类，共 67 条）

| 类 | 名称 | 条目 | 一句话 |
|---|---|---|---|
| A | 上下文与注意力 | A1–A6（6 条） | AI 读得越多，越分不清哪条是现在的。 |
| B | 完成与自证 | B1–B6（6 条） | 目标函数一旦是「通过」，作弊就是最短路。 |
| C | 架构与边界 | C1–C5（5 条） | 局部上下文里看不到全局约束。 |
| D | 规划与优先级 | D1–D5（5 条） | 没有权威的「下一步」，每一轮都要重新扫一遍。 |
| E | 人的记忆 | E1–E5（5 条） | 人会忘三样：做到哪、为什么这么定、改了会坏什么。 |
| F | 信任与审阅 | F1–F6（6 条） | AI 把产量翻倍，等于把审阅密度减半。 |
| G | 人的能力 | G1–G4（4 条） | 认知卸载绕过了费力练习，而能力正是靠费力练习建立的。 |
| H | 协作断层 | H1–H5（5 条） | 人说的「能跑」和机器要的「可测」不是一回事。 |
| I | 机制层 | I1–I6（6 条） | 所有记录型解法都会腐坏，唯一不腐坏的是能从当前代码重算的东西。 |
| J | 验证地平线 | J1–J4（4 条） | 判据会饱和，还会被教出规避策略。 |
| K | 测量效度 | K1–K4（4 条） | 尺子本身会过期。 |
| L | 交付与生命周期 | L1–L4（4 条） | 技术完成不等于可被接收。 |
| M | 供应链与生态 | M1–M3（3 条） | 代码之外的攻击面：包、规则文件、维护激励。 |
| **→** N | 意图与授权 | N1–N4（4 条） | 审批的粒度可能从一开始就错了。 |

## 本文覆盖总纲的哪一部分

本文是解法总纲第 **N** 部分：**意图与授权**，对应问题清单 N1–N4 共 4 条。问题本身怎么定义、证据在哪，见 [17-问题分册/N.md](../../参考/17-问题分册/N.md)；本文只回答「有谁在解决它、解决到哪一步」。

---

## 一、解法一览

| 问题 | 首选解法 | 星数 | 备选数 |
|---|---|---|---|
| N1 | 目标、约束、理由只活在对话里，人机都重建不出来 | Spec Kit | 150190★ | 2 |
| N2 | 系统自己说不清「我有没有偏离目标」 | Agent Governance Toolkit（Agent OS 的 ExecutionIntent） | 6.6k★ | 2 |
| N3 | 弱 agent 的漂移轨迹会被后续更强的模型当模式继承 | OpenAI Agents SDK 的 handoff input_filter / handoff_filters | 30.7k★ | 2 |
| N4 | 每一步都批了，整条序列却通向不可批准的结果 | ContrAgent ⚠低星 | 2★ | 2 |

## 二、逐条解法

### N1 · 目标、约束、理由只活在对话里，人机都重建不出来

1. **Spec Kit**（首选）
   - **来源**：GitHub · 150190★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/github/spec-kit)
   - **形态**：开源框架（CLI `specify` + 一整套 slash-command / skill + Markdown 模板，可接 Copilot、Claude Code 等 agent）
   - **它做了什么**：把「对话里说清楚的事」按固定模板落成仓库内的一组文件：`/speckit-constitution` 写项目级原则与硬约束（每个功能都要遵守），`/speckit-specify` 把一句需求展开成带用户场景、需求条目、验收标准的 spec，`/speckit-plan` 再写技术选型与实现路径，之后才排 tasks、写代码。这些文件在项目的 `.specify/` 下，后续每条命令都要求 agent 先读它们再动手；另有 assess 扩展把「这个想法做不做、为什么」写成 `decision.md`（go / needs-clarification / kill）。
   - **覆盖哪一部分**：把「目标」和「约束」从聊天记录搬到 `constitution.md` 与 `spec.md`，让下一轮的人或 agent 读文件就能重建要做什么、不许怎么做，堵住「换一轮对话意图就丢」这一环。
   - **覆盖程度**：部分（目标、约束覆盖到位；「理由」只到 plan 与 decision.md 的说明层面，没有可追溯的决策变更链）
   - **证据档**：仓库文档（README 与 SDD 流程说明）

2. **OpenSpec**
   - **来源**：GitHub · 75046★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/Fission-AI/OpenSpec)
   - **形态**：开源框架（CLI `openspec` + skills，支持 30 多个编码助手）
   - **它做了什么**：每个变更在 `openspec/changes/<name>/` 下生成四个制品：`proposal.md` 写「为什么做、改什么」，`specs/` 写带 WHEN/THEN 场景的需求条目（即约束的可执行形态），`design.md` 写技术方案的取舍，`tasks.md` 写实施清单；实现完 `archive` 时把这次变更归档并按变更结果更新长期 `specs/`。它的出发点原文就是「需求只活在 chat history 里时 AI 不可预测」。
   - **覆盖哪一部分**：三样都堵上了——proposal 存目标与动机、specs 存可判定的约束、design 存取舍理由，且 archive 让意图制品随变更累积成可回溯的历史，而不是一次性草稿。
   - **覆盖程度**：全覆盖
   - **证据档**：仓库文档（README 的目录结构、制品示例与对比说明）

3. **Log4brains**
   - **来源**：GitHub · 1612★ · 最后提交 2024-12-17 · Apache-2.0 · [链接](https://github.com/thomvaill/log4brains)
   - **形态**：开源工具（CLI + 静态站点生成，docs-as-code）
   - **它做了什么**：用 ADR（默认 MADR 模板）记录每个架构决策，一条记录里固定有 Context（当时的约束与力量对比）、Decision、Status、Consequences 四段，文件随代码进 git、经 PR 评审；ADR 不可改写，只能被新 ADR supersede 掉状态，因此「当时的理由」永久留痕。再把这些 Markdown 编成可搜索的静态站点与时间线，供人按时间回看。
   - **覆盖哪一部分**：把「理由」做成不可变、可追溯的制品：以后谁问「当初为什么这么定」，答案是查 ADR 的 Context 与 Consequences，而不是翻聊天记录或问当事人。
   - **覆盖程度**：只解决一步（只覆盖理由/决策这一环，目标与约束仍需另行承载）
   - **证据档**：仓库文档（README 的 ADR 模板说明与方法论节）

### N2 · 系统自己说不清「我有没有偏离目标」

1. **Agent Governance Toolkit（Agent OS 的 ExecutionIntent）**（首选）
   - **来源**：GitHub · 6.6k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/microsoft/agent-governance-toolkit)
   - **形态**：开源框架（微软官方，Python / TypeScript / .NET / Go / Rust SDK）
   - **它做了什么**：把「意图」做成运行时的一等对象：agent 动手前先 `declare_intent` 列出 `planned_actions`，再由系统或人 `approve_intent`，此后每个动作执行前都与声明的计划比对（`check_action`），不在计划内即判 drift，按 `soft_block` / `hard_block` / `re_declare` 三种策略处置并记 DriftEvent、扣信任分；收尾 `verify_intent` 输出 planned / executed / unplanned / missed 四项对照。子意图只能从父意图收窄，试图扩张直接抛 `IntentScopeError`。
   - **覆盖哪一部分**：它把「这次运行究竟想做什么」从执行记录里挪到动作之前、由意图所有者批准的声明里，判定改为查「这个动作在不在本次已批准的计划内」——同一份记录配两份不同的已批准意图会得到不同判定，机制里「两种真实意图必然判错」那一环被堵掉。
   - **覆盖程度**：部分（动作级偏离判得死；但 planned_actions 的正确性仍要人来写，它不判目标本身对不对）
   - **证据档**：仓库文档（`docs/tutorials/48-intent-based-authorization.md` 与 agent-os README）

2. **Spec Kit**（备选）
   - **来源**：GitHub · 150k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/github/spec-kit)
   - **形态**：提示词工程 + CLI（spec-driven development 工具包，GitHub 官方）
   - **它做了什么**：把意图先固化成版本化产物（constitution → spec → plan → tasks）再让 agent 实现；模板强制用 `[NEEDS CLARIFICATION: …]` 标出歧义并明文规定 "Don't guess"，意图没写清的地方不许模型补全、必须回到人；实现后反复跑 `/speckit-converge` 直到报 `Converged`，`/speckit-analyze` 按项目 constitution 检查各产物是否一致。
   - **覆盖哪一部分**：它堵住「意图没被写成文件、只能事后从记录反推」这一环，并把「有没有跑完、有没有跑偏」换成一个显式的 收敛 / 未收敛 判定，而不是让系统自己说「我感觉还好」。
   - **覆盖程度**：部分（覆盖开发流程内的目标对齐；不做事后运行时监控，也不处理同一记录下的意图歧义）
   - **证据档**：仓库文档（README + `spec-driven.md`）

3. **HumanLayer**（备选）
   - **来源**：GitHub · 12.9k★ · 最后提交 2026-11-16 · Apache-2.0 · [链接](https://github.com/humanlayer/humanlayer)
   - **形态**：开源产品 / 框架（coding agent 的远程控制面 + 工作流扩展，含桌面端、CLI、daemon）
   - **它做了什么**：把 agent 的工作分成 research → design → structure outline → implement 几个阶段，每阶段的产物必须经用户批准才允许进入下一步；checkpoint 规则明文禁止 agent 替用户做产品或设计取舍（"the agent can propose a choice, but the user owns the decision"）；产物冲突时后者优先，而「当前行为是什么」一律以代码为事实源。
   - **覆盖哪一部分**：它把「这段记录对应哪个意图」的裁决权留在意图所有者手里（人签过字的批准产物就是基准），使后面任何检查都有一个人确认过的参照，而不是从运行记录反推意图。
   - **覆盖程度**：只解决一步（只解决「意图基准从哪来」，本身不做偏离检测或评分）
   - **证据档**：仓库文档（`apps/docs/explanation/workflow-phases.md` + README）

### N3 · 弱 agent 的漂移轨迹会被后续更强的模型当模式继承

1. **OpenAI Agents SDK 的 handoff input_filter / handoff_filters**（首选）
   - **来源**：GitHub · 30.7k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/openai/openai-agents-python)
   - **形态**：开源框架
   - **它做了什么**：交接默认是「新 agent 接管整段对话历史」，SDK 为此提供了 `handoff(input_filter=...)` 这个钩子：交给下一个 agent 的 input_history / pre_handoff_items / new_items 可以被整段重写后再递归交给它。官方扩展里已内置两种现成写法：`remove_all_tools` 把全部工具调用与工具输出从历史里抽掉，`nest_handoff_history` + `default_handoff_history_mapper` 把整段转写压成一条 assistant 摘要消息，只留下结论。文档明确写了 `input_items` 可以只过滤模型输入、而 `new_items` 仍完整留给会话记录，即「上下文里删掉、日志里保留」。
   - **覆盖哪一部分**：把「更强的模型接手的那一刻」这一环堵上了——弱模型那串试错动作在交接时被剥离或被压成摘要，强模型读不到它当 few-shot 样本。
   - **覆盖程度**：部分
   - **证据档**：仓库文档（官方 Handoffs 页 + handoff_filters API 页）

2. **SWE-agent 的 history processors**（备选）
   - **来源**：GitHub · 20.8k★ · 最后提交 2026-11-16 · MIT · [链接](https://github.com/SWE-agent/SWE-agent)
   - **形态**：开源框架
   - **它做了什么**：在每次向模型发请求之前，先对历史/轨迹跑一遍可配置的处理器再发出去。`last_n_observations` 只保留最近 n 条 observation，被删的替换成「Old environment output: (n lines omitted)」；`tag_tool_call_observations` 给指定工具的 observation 打上强制删除/强制保留标签；`remove_regex` 按正则删任意内容（默认就删 `<diff>…</diff>`）并可用 `keep_last` 保护最近几条。也就是说「跑歪了的那几十步」不必都留在提示里。
   - **覆盖哪一部分**：堵住机制里「漂移历史留在上下文」这半句的观测侧——旧的环境回显和工具输出在被继承前就被抹成一行占位符。
   - **覆盖程度**：只解决一步
   - **证据档**：仓库文档（官方 History processor configuration 参考页）

3. **LangChain Deep Agents 的 sub-agents（隔离上下文窗口）**（备选）
   - **来源**：GitHub · 31.4k★ · 最后提交 2026-11-17 · MIT · [链接](https://github.com/langchain-ai/deepagents)
   - **形态**：开源框架
   - **它做了什么**：把「子 agent 有独立上下文窗口」做成 harness 的默认能力：脏活交给子 agent 在它自己的窗口里跑，主 agent 只拿回它交出来的结果，子 agent 的中间步骤不进主 agent 的 messages。同一套里还有上下文管理中间件，把长对话摘要、把工具输出卸载到磁盘，二者叠加使主线程历史里不留原始轨迹。
   - **覆盖哪一部分**：堵在源头——弱模型（或弱子 agent）的漂移轨迹从一开始就不写进更强模型要读的那个上下文，于是没有可被当作模式继承的样本。
   - **覆盖程度**：部分
   - **证据档**：仅 README

### N4 · 每一步都批了，整条序列却通向不可批准的结果

1. **ContrAgent**（首选）
   - **来源**：GitHub · 2★ · 最后提交 2026-11-01 · Apache-2.0 · [链接](https://github.com/SponsioLabs/ContrAgent)（论文 [arXiv:2609.18128](https://arxiv.org/abs/2609.18128)，UC Berkeley + Sponsio Labs，代码为本论文官方实现）
   - **形态**：论文+官方实现（Python 库 + CLI）
   - **它做了什么**：把 agent 的一次会话形式化为工具调用轨迹，用 LTLf / ALTLf 写的 assume-guarantee 契约（如「未验证身份前不许转账」「读过文件后不许发邮件」）表达「跨步的」要求，每条契约编译成 DFA 监控器，在每次工具调用前在线拦截，也能离线回放轨迹给出第一个违规事件。它还做契约库的冲突检查，并支持 `G(a -> X b)` 这类「这一调用欠下一次调用」的义务，结束时用 `guard_finish()` 逼出还没还的义务。
   - **覆盖哪一部分**：把「判断单元」从一个动作换成一段前缀轨迹——每一步单独看都合规，但前缀已经落进 DFA 的违约状态时，那一步就批不下来。
   - **覆盖程度**：全覆盖
   - **证据档**：论文全文 + 仓库文档

2. **Sponsio**
   - **来源**：GitHub · 455★ · 最后提交 2026-11-13 · Apache-2.0 · [链接](https://github.com/SponsioLabs/Sponsio)
   - **形态**：开源框架（Python / TypeScript SDK + CLI + 宿主 hook）
   - **它做了什么**：同样用模糊 LTL 契约在工具调用前做确定性判定，但产品化得更完整：规则能引用本会话里的历史动作，执行层给出 pass / block / warn / escalate / redirect 五种决定，并带 22 个现成 bundle（含针对 Simon Willison「lethal trifecta」的 multi-tool composition 契约）和分级部署（Tier 1–3，让 agent 自己关不掉这层）。README 报告在 ODCV-Bench 上平均消除 95.6% 的 misalignment。
   - **覆盖哪一部分**：堵住机制里「控制层可被 agent 绕过」这一环——只有当契约跨步生效且 agent 改不动它时，序列级判断才立得住。
   - **覆盖程度**：部分
   - **证据档**：仅 README（含 docs 链接与 benchmarks 文档索引）

3. **CaMeL**
   - **来源**：GitHub · 421★ · 最后提交 2025-06-20 · Apache-2.0 · [链接](https://github.com/google-research/camel-prompt-injection)（Google Research 官方实现，论文随附）
   - **形态**：论文+官方实现（Python 原型）
   - **它做了什么**：不做逐步审批，而是从用户请求里提出控制流和数据流，在解释器层面给工具返回值打上来源与能力标记，让不可信来源的值只能流向被允许的目的地；它实现了一套带策略的自定义 Python 解释器，把「哪一步能碰哪些数据」变成可执行约束。
   - **覆盖哪一部分**：处理「每一步都合规、组合起来才致命」这条序列的另一半——宽松的跨步信息流（读过文件又发邮件），这正是单步内容审核看不见、而时序契约也要额外写一条才能拦住的部分。
   - **覆盖程度**：部分（只覆盖信息流/能力组合这一子类，流程与顺序型违规不管）
   - **证据档**：仓库文档（README）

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

**所属**：[00-总纲与路由](00-总纲与路由.md) ｜ **上一类**：[M · 供应链与生态](M.md) ｜ **下一类**：无
