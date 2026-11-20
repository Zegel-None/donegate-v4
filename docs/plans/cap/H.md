# 能力块 H · 交接包六节 + 接收方验收记录 + 十分钟实测 —— 与开源项目池对照

**评审员**：cap-h-handover（只读；未改任何文件）　**日期**：2026-11-20
**路径口径**：仓库根 = `D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V3`（V2 里没有这些文件，`交接包.md`/`pilot-w21-score.mjs`/`设计/adr/` 只在 V3）。
**证据分档**：我方结论一律给 `文件:行`；候选给文档片段。池内候选深度沿用 `26-AI编程提效工具横评` 的分档（readme/source），**无一 tested**；【池外】项为本次 `web_search`/`web_fetch` 实读 README/官方站。

---

## 1. 我们这块到底做了什么

**六节是什么**（`node-contract/references/交接包.md:12` 一次写全，节名与节序照 `handover` 输出、不加节不改名）：

| # | 节 | 内容硬约束 | 证据 |
|---|---|---|---|
| 1 | 当前状态 | 六栏总账 + 通过四分**逐格照命令输出抄**；六栏相加必须等于总项数；不许凭会话记忆报数 | `交接包.md:13`、`交接包.md:26` |
| 2 | 下一个该做的 | `gaps` 里**只挑一条**，写清契约 + 判据，判据必带 `claim`/`observable`/`scope` 三项，缺一项接收方跑不起来；不在缺口前 3 位要写 `skipReason` | `交接包.md:14`、`02-规格.md:1090` |
| 3 | 未定事项 | 无牙项与未做实验项要带证据线索；没做过实验的写「未做实验」（状态仍是「通过」），**不许写成「无法判断」** | `交接包.md:15`、`02-规格.md:303` |
| 4 | 最近三条决策 | 不可改写，只能被新记录取代；人写、Agent 只能起草 | `交接包.md:12`、`02-规格.md:165` |
| 5 | 已知缺口 | 含「已知不做 + 理由」这条出口 | `02-规格.md:849` |
| 6 | 怎么跑起来 | 三条命令**原样可粘**（冒烟 / 该契约判据 / `status`），写子进程直跑形态、不写经 `pnpm` 的；本档位 T0/T1/T2 也写在这节 | `交接包.md:16`、`交接包.md:27` |

**为什么「接收方验收记录四要素」算门禁**——它把「文档写了」升成「文档被用过了」：
- 四要素：**谁跑的 / 命令原文 / 看到的输出 / 卡住的格**，「四要素缺一即空」「只复述文档不算」（`交接包.md:17`）；出口 2 写明「缺节或字段为空判失败」（`交接包.md:23`）。
- 它被挂进门 0.4：项目进阶段 6 后，`HANDOVER.md` 六节齐**且**含一条非空验收记录才算有资格开工；阶段 1–5 不查（`02-规格.md:1091`）。
- **关键在它是一条「半门禁」，我们自己是这么写的**：门 0.4「**只判存在性，不判质量**……这两条是半门禁，残余风险写在台账的 `residual` 里」（`02-规格.md:1097`）。所以它挡的是「一份没被人跑过的交接包」，**挡不住「记录糊弄」**——糊弄这一层由第 3 条（十分钟实测）兜。

**「十分钟实测」测什么**（`交接包.md:24` 出口 3 / `02-规格.md:850` 阶段 6 ① / `06-验证方案.md:68-79`）：
- 做法：**3 个没参与过的会话，只给 `HANDOVER.md`**（不看项目任何其他文件），**计时**答四问——现在做到哪 / 下一步做什么 / 怎么验证 / **这份文档不覆盖什么**。
- 判据：3/3 四问全对**且**中位耗时 ≤10 分钟；有 1 个不全对或超时即失败。
- **测的不是「读得快」**：第四问「不覆盖什么」是实测后加的，理由原话是「原三问全是考『文档里有什么』，没有一问考『文档里缺什么』」（`06-验证方案.md:73`）。四问合起来测的是**只给文档能不能接上**——能不能复述现状、能不能挑出下一步、能不能把验证路径原样跑起来（出口 6 另判「命令可粘」，`交接包.md:27`）、以及**知不知道自己不知道什么**。第四问答成「都覆盖了」直接判失败（`交接包.md:25`）。
- **评分器怎么落地**（`skill/pilot-w21-score.mjs`）：四问用四组正则逐问命中（`pilot-w21-score.mjs:28-34`）；「都覆盖了」话术单独判红（`:35`）；耗时从 VERDICT 文本里抓秒数（`:37-39`）；验收四要素用 `lastIndexOf` 取**真标题在文末**的那个子块——因为写作方常在缺口清单里用反引号引用这个字面标题，`split[1]` 会把三份完整记录误读成「没填」（`:43-54`，自纠见 `08-试点读数.md:1438`）；按包判 `list.length===3 && okCount===3 && median<=600`（`:83`）。
- **读数**：W21 四包 × 3 接收方，12/12 全落盘、四问全对 12/12、零例「都覆盖了」、命令零改动可粘 12/12、**全局中位 24 秒**（门槛 600 秒，差 25 倍），单份 16.7–46 秒（`08-试点读数.md:1430`）。W19 缩样（1 接收方/包）中位约 43 秒、已如实记缩样偏差（`08-试点读数.md:1636-1637`）。

---

## 2. 谁在做同一件事（逐个点名 → 对应我们哪一节/哪条规则）

| 候选 | 对应我们哪一节 / 哪条规则 | 它做到哪一步（片段） |
|---|---|---|
| **GitHub Spec Kit**（规格线，借鉴，source；150,691★ MIT） | 六节里的 2/3/4/6 的**素材**；对位 `handover` 命令本身 | 四模板 constitution/spec/plan/tasks「把规格做成强制工件」，最后一步 handoff summary 直接交下一阶段。反证：Issue#75「制造工作的幻觉」、实测约十倍慢（`26-…横评.md:46,122`、`.jsonl` spec-kit 条） |
| **OpenSpec**（规格线，借鉴，source；75,276★ MIT） | 对应第 2 节 `gaps` 与门 0.3 的 `skipReason`——但它做的是「变更先成提案过审再动手」 | `openspec validate --strict` 把警告变失败（退出码非零）→ 接钩子/CI 成硬门禁（`26-…横评.md:90`）。反证：中文实测「执行全靠 AI 自觉」、agent 自批变更（`26-…横评.md:110`） |
| **gsd-core**（流程线，借鉴，source；11,707★ MIT） | **最接近第 6 节 + 十分钟实测的第 4 问**：零上下文校验 | 研究/规划/执行/校验全交 fresh-context 子代理，`PLAN.md` 带验收标准，执行前过 **plan-checker 独立校验**，工件落 `.planning/` 与 `STATE.md`（`26-…横评.md:49,96`） |
| **spec-kitty**（流程线，可选，readme；1,731★ MIT） | 对应第 1 节「状态」+ 第 4 节决策**留痕**：评审门禁做成仓库原工件（审计轨迹） | spec→plan→tasks→next→review→accept→merge 全进 git，reviewer accept/reject/merge（`.jsonl` spec-kitty 条） |
| **spec-workflow-mcp**（流程线，可选，readme；GPL-3.0，**维护者已暂停**） | 对位「门禁不许跳过」 | Requirements→Design→Tasks 顺序审批，「不批不许下一步」的工具层强制（`26-…横评.md:51`） |
| **BMAD-METHOD**（规格线，借鉴，source；NOASSERTION） | 对位第 2/3 节的角色分工产出 | 角色化 agent 经引擎与模板库产出 brief/PRD；**反证：无机器强制**，「装了不等于生效」（`26-…横评.md:106`） |
| **ai-dev-tasks**（规格线，借鉴，source；7,797★ Apache-2.0） | 对位第 2 节的「先问清再动手」 | `create-prd.md` 先问 3–5 个带选项的澄清问题再写 PRD（`26-…横评.md:50,123`） |
| **agent-os**（规格线，可选，readme；5,626★ MIT） | 对位第 6 节的「新人上手读什么」 | standards 发现→按需注入；**本体方法较薄**（`.jsonl` agent-os 条） |
| **Cline Memory Bank**（我方卡片自列参照，`交接包.md:34`） | 对位六节整体结构 | 固定结构 `memory-bank/` 承载当前焦点与进度，会话开头读、有变化回写——**靠 agent 自觉回写**，本体不在 26 池内 |
| **beads**（我方卡片自列参照，`交接包.md:35`） | 对位第 1 节的「状态是唯一真相」 | 现状放进 Dolt 依赖图，agent 的 claim/close 就是人看到的同一份状态；要装 CLI + push/pull。本体不在 26 池内 |
| **openqodex**（质量线，借鉴，readme；1,197★ Apache-2.0） | 对位三要素里的「输出/证据」与防自审自过 | 独立 reviewer、证据必须带可校验引用行、扫描发现必须全部被回应、push 前强制过门（`26-…横评.md:92`） |
| 【池外】**adr-tools** | 对位**第 4 节「最近三条决策」** | `adr init doc/architecture/decisions`、`adr new <title>` 自动编号建文件、`adr new -s 9 …` 标记**取代**并把旧 ADR 状态改成 superseded → [README](https://raw.githubusercontent.com/npryce/adr-tools/master/README.md) |
| 【池外】**log4brains** | 对位第 4 节 + **第七节的「给别人用」** | docs-as-code 知识库：ADR 写 markdown 存 git、`log4brains adr new` 交互式建、静态站发布（GitHub/GitLab Pages/S3）、时间轴、可搜索、*ADR 不可变只有 status 能改*、默认 MADR 模板、**danger：不强制 markdown 结构、不用编号 schema**、要**全量 git 历史** → [README](https://raw.githubusercontent.com/thomvaill/log4brains/develop/README.md) |
| 【池外】**arc42** | 第 2/3/5/6 节是它的「Constraints / Risks & Technical Debt / Solution Strategy」的对位；**但它是一份模板 + 方法，不是交接件** | 12 节模板，第 9 节「Architectural Decisions」、第 11 节「Risks & Technical Debt」、第 12 节 Glossary；方法六活动第 5 条「accompany the implementation：**要真的看源码、把实现与目标比对**」第 6 条「analyze and evaluate：定期回头看决定还成不成立」→ [overview](https://arc42.org/overview)、[method](https://arc42.org/method) |
| 【池外】**C4 model / Structurizr** | 只对位「架构图」这一块，六节里**没有对应节** | "models as code"，一份 DSL 模型出多张 C4 图；MCP server 能 **parse & validate DSL**、导出 PlantUML/Mermaid → [structurizr.com](https://structurizr.com/) |
| 【池外】**README 校验清单**（github-readme-generator 的 `validation-checklist.md`） | **对应出口 6「命令可粘」的结构性检查**，是本池里最接近「能机器判」的一个 | 12 条检查逐条可机判：「Every command exists in a source and is reproduced exactly」「Every relative path and referenced root file exists」「No placeholders」，并要求在交接摘要里写明「which information could not be proven」→ [validation-checklist.md](https://raw.githubusercontent.com/pekral/github-readme-generator/master/skills/github-readme-generator/references/validation-checklist.md) |
| 【池外】**Runbook 模板**（Google SRE Workbook 第 9 章形态） | 对位第 6 节「怎么跑起来」 | 要求在**非生产环境先验证每一步**、每次事故后回顾更新 → [runbook 模板](https://github.com/axoviq-ai/synthadoc/blob/c15f621dd8cb8f4bd5f0449906823da1a8fb337c/synthadoc/templates/technology/software-dev/raw_sources/runbooks/template-runbook.md) |
| 【池外】**DoD（Definition of Done）** | 对位第 1/5 节「什么算完」的清单化；**业界实现就是 CI 门禁** | 「feature is done when: AC met / code reviewed / tests ≥80% / docs updated…」，执行机制是 pre-commit hook 与 CI 拒绝合并 → [universal-dev-standards/core/checkin-standards.md](https://github.com/AsiaOstrich/universal-dev-standards/blob/e7db7ca46667404caf718817b754fb4fe9a4ca60/core/checkin-standards.md)；/verify-done skill 把 DoD criteria 逐条**只检查还没过的项** → [pair verify-done](https://github.com/foomakers/pair/blob/main/packages/knowledge-hub/dataset/.skills/capability/verify-done/SKILL.md) |

---

## 3. 结论

> **局部替代** —— 可替代的是**「六节的形状 + 第 4 节的决策记录管理 + 第 6 节命令粘贴形状」这三块模板层**；**替代不了「接收方验收记录」与「十分钟实测」这两条验收层**。

细分：
- **完全替代的**：第 4 节决策记录（adr-tools / log4brains 直接可用）、第 6 节的命令清单形状（README 校验清单）、第 1 节的「状态表格怎么排」（arc42 模板 / spec-kit 四模板）。
- **替代不了的**：出口 2 的「验收记录非空」、出口 3 的「3 会话 × 四问 × 中位 ≤10 分钟」——**没有任何候选在做「把交接件交给一个没参与过的接收方、只给这份文档、计时、按固定题本判对错」这件测量**。gsd-core 的 plan-checker 是同一「零上下文校验」思路，但它校验的是 **PLAN（计划）**、对象是执行前的规格，不是交接件、不是接手人、不计时（`26-…横评.md:96`）。
- **必须保留我方口径的理由**：我方卡本身已经把「业界参考」写进 `交接包.md:31-37` 并给了两个代价（按 `adr/015-说现成做法不适用必须给两个代价.md`），它列的三个参照（Spec Kit / Cline Memory Bank / beads）与本次检索结果一致——**没有新增的反证推翻这张表**，只新增了两个它没列的（adr-tools、plan-checker 类）。

---

## 4. 「交接文档的质量」这一层：OSS 有没有能机器判的？

**能机器判的（替代「模板」）：**
- **命令可粘 / 路径存在 / 无占位符**：README 校验清单第 1、3、7 条是硬结构检查（上表链接），可映射成退出码。
- **DSL 与图的一致性**：Structurizr MCP server 的 *parse & validate DSL*。
- **决策记录的不可改写**：adr-tools 的 `-s` 只改**旧 ADR 的 status 行**，其余不许动；log4brains 明写「an ADR is immutable. Only its status can change」。
- **DoD 项**：亮在 CI 上，pre-commit hook 拒绝提交（universal-dev-standards 的示例）。

**不能机器判的（替代不了「验收」）：**
- **「接手的人能不能用」**：没有任何一个候选的输出是「某个没参与过的人/会话读完这份文件后的作答与耗时」。log4brains 自己也承认「**No enforced markdown structure: you are free to write however you want**」——它连结构都不强制，更不判可用性。
- **arc42 的方法层直接点了这一条**：第 5 活动要求「actually looking into the source code（code reviews）**and comparing the implementation against the target**」，并说「Tools can help, but for critical parts of the system, **people should review**, since only they can ask for reasons and judge them」——**业界共识是人来判，不是机器判**（[arc42 method](https://arc42.org/method)）。
- **一根针**：README 校验清单已经把「which information could not be proven」写进交接摘要——这是我方**第四问「这份文档不覆盖什么」**在业界唯一近似的存在，但它判的是**写方自己**承认哪些没证明，**不是我方那种「换个接收方来答、答不全就红」**。两者方向相反：前者是自陈，后者是被测。

**所以**：模板层能整体换；**验收层不能换，最多能借 README 校验清单的 12 条做出口 6（命令可粘）的机器化——这一步我方现在是人工判的**（`pilot-w21-score.mjs:41-42` 只有 `cmdRan`/`cmdOutput` 两条正则，不看路径是否真存在）。

---

## 5. 我们凭什么：这套测法 OSS 有没有等价物？

**没有等价物。** 逐条比：

| 我们的要素 | 谁沾边 | 差在哪 |
|---|---|---|
| **只给这一份文档，不给别的** | gsd-core plan-checker（零上下文子代理） | 校验对象是 PLAN，不是交接件；无「只给一份」的约束，也无计时 |
| **3 个全新会话**（足样，n=3/包） | 无 | 池内全是人审或 CI 判，没有「多个独立接收方」这个维度 |
| **固定四问、不许改题本**（换三问五问即失败，`交接包.md:25`） | DoD / README 清单 | 那些是**清单**（有/无），不是**问答**（答得对不对）；清单可被「都勾了」糊弄 |
| **对/错可判**（四问逐问全对才算） | README 清单第 9 条「document reads in order」 | 判的是文档内部属性，不是读完的人的产出 |
| **计时 + 中位 ≤10 分钟** | 无 | 池内 60 个候选**一个都没有时间型判据**；26 横评第六节已点明「60 个里没有一个能证明自己降低了翻车率」 |
| **半门禁的诚实边界**（只判存在性、不判质量） | — | 我方自己在 `02-规格.md:1097` 写死；这条恰恰是候选们缺的那句 |

**我们凭什么站得住**：读数不是自述——12 个接收方、四问 12/12、验收四要素 12/12、命令零改动可粘 12/12、全局中位 24 秒，且**足样后反而比缩样更快**（43s→24s），并**没有出现「第 3 个会话终于卡住」的衰减**，四包各自三份都落在同一区间（`08-试点读数.md:1430-1432`）。仪器还自纠过一次假阴性（`08-试点读数.md:1438`）——**读数可信度靠的是评分器能被证伪，而不是分数好看**。

---

## 6. 风险：接 adr-tools / log4brains 会不会与 `decisions/` 目录约定冲突？

**会，而且冲突不止一处。** 我方 `decisions/` 的约定（`02-规格.md:158-166`）：

| 我方规则 | adr-tools / log4brains 的实际行为 | 冲突判定 |
|---|---|---|
| 目录固定 `decisions/` | 默认 `doc/adr`（adr-tools 可 `adr init doc/architecture/decisions` 指定；log4brains 靠 `.log4brains.yml` 的 `project.adrFolder: ./docs/adr`，可配 `decisions`） | **可解**：两者都能配到 `decisions/`，但要多一个配置文件 `.log4brains.yml`（log4brains 才需要；adr-tools 用 init 参数即可） |
| 文件名 `<日期>-<短名>.md`（`02-规格.md:158`） | adr-tools 用**递增编号** `0001-*.md`；log4brains 用 `YYYYMMDD-adr-title.md` 且**刻意不用编号**避免合并冲突 | **真冲突**：adr-tools 的编号方案与我方日期前缀不同形。**log4brains 的日期方案与我方 `<日期>-<短名>` 更接近**，且它把 ADR 的 ID 定为文件名 slug（`YYYYMMDD-adr-title.md`）——否则无法识别 |
| **固定五段**：问题 / 可选方案 / 选了哪个 / 为什么 / **什么条件下翻案** | adr-tools 用 Nygard 模板（Title/Context/Decision/Status/Consequences）；log4brains 默认 MADR、**不强制任何 markdown 结构** | **真冲突且是硬的**：我方第 5 段「什么条件下翻案」在 Nygard 模板里没有对应节；log4brains 恰恰明文「No enforced markdown structure: you are free to write however you want」——**它不做结构校验**，我方的五段校验也没人替我们做 |
| **不可改写，只能被新记录取代**（`02-规格.md:165`） | adr-tools `-s` 会**改写旧 ADR 的 status**（改成 superseded）；log4brains「ADR is immutable. Only its status can change」 | **表面冲突、实质相容**：两者都改 status 行。**但我方 `skill/check-decisions.mjs:2` 判的是「`decisions/` 下已存在的文件，git 历史里不许出现修改，只许新增」，且「`git status` 里已跟踪文件的未提交改动（M）也算改写」**——`adr new -s 9` 恰好会在 `decisions/` 里产生一个 M。**接 adr-tools 会让我方常跑判据直接变红。** |
| 人写、Agent 只能起草、必须人确认（`02-规格.md:166`） | log4brains `adr new` 会**打开编辑器**并自动猜元数据（作者/日期从 git log 猜） | 不冲突（仍是人编辑），但「自动猜元数据」会引入非我方写的字段，`check-decisions.mjs` 之外多一层要核的东西 |
| 门 0.2：当前 `INTENT`/`CONSTRAINTS` 哈希必须出现在**最近一条决策记录**里（`02-规格.md:1089`） | 两者都不写哈希、不管哈希 | **真缺口**：接了它仍需我方自己回写哈希字段；`check-decisions.mjs:17` 已注明「把整份旧记录另存成新文件名、内容重写」机器分不出来，靠门 0.2 人工兜底——**引入自动生成器会让这个兜底更容易被绕过**（自动编号 + 自动改名正是「另存成新文件」的形状） |
| 不引入外部依赖（`交接包.md:35` 对我方「0 外部依赖」的自陈） | adr-tools 是 **bash 脚本**（Windows 需 WSL/Git Bash）；log4brains 要 **Node + 全量 git 历史**（README 三处强调 `fetch-depth: 0`） | **代价可估**：adr-tools 在 Windows 上要一套 POSIX shell，与「判据一律 `node scripts/…` 直跑」的纪律（`AGENTS.md`）不同形 |

**处置建议（若一定要接）**：
1. **只接 log4brains 的「发布层」不接「记录层」**：把它当 `decisions/` 的**只读静态站渲染器**（`.log4brains.yml` 指到 `decisions/`），ADR 仍由我方按五段人手写。这样 `check-decisions.mjs` 不受影响。
2. **adr-tools 的 `-s` 与其编号方案不接**：supersede 一律按我方 `02-规格.md:165`「取代关系写在新记录里」（新增文件，不改旧文件），否则 `check-decisions.mjs` 必红。
3. **不接它的模板**（Nygard / MADR 都没有第 5 段「什么条件下翻案」）。
4. 若接，必须按 `adr/015` 补一张两行代价表（现成做法代价 vs 我方代价），否则按 `02-规格.md` 的口径视为未决定。

---

## 附：本次未能核实的（如实记）

- 26 横评全池 **tested=0**，本报告对候选的结论全部停在「读 README / 读官方文档」档，**没有一条经过本机真装跑过**（`26-…横评.md:5,104`）。
- Cline Memory Bank 与 beads 只在**我方卡片**（`交接包.md:33-35`）里作为参照出现过，**不在 26 池的 60 个候选内**，未独立核实其当前状态。
- 【池外】七项只读了 README 或官方站点，**未核许可证与最后推送时间**（adr-tools=MIT 量级、log4brains=Apache-2.0 两者 README 自陈；arc42=CC BY-SA 4.0 模板许可；Structurizr 开源核心 + 企业版）
- 我方出口 6「命令可粘」的**机器化程度**：评分器只有 `cmdRan`/`cmdOutput` 两条正则（`pilot-w21-score.mjs:41-42`），**并不检查命令里的路径是否真存在**——这一项比 README 校验清单第 1、3 条弱，是可补的增量。
