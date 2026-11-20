# 能力块 E · 段位分批生效（T1a/T1b/T1c/T1 · 事件驱动 + 时间兜底「到点不过」）对照评审

**结论**：`局部替代`（只能替「阶段」与「阶段间的产物依赖」，替不了「到期强制/判不过」）。
**证据路径说明**：`skill\check-rot.mjs` 与 `node-contract\references\门2-判据.md` 不在 V2 工作区，实测在 `V3\tools\check-rot.mjs`、`V3\node-contract\references\门2-判据.md`；`check-cards.mjs` 里没有段表检查（`V3\skill\check-cards.mjs` 全文无 T1/段位），段位相关的是卡文与 `V3\skill\pilot-gate2-audit.mjs`。口述「段表 3/5/8/9」「§15.6 七条」在 V3 成立、V2 已过时。以下 file:line 一律指 V3。

---

## 一、我们这块到底做了什么

**1.1 四段各生效哪几条**（`设计/02-规格.md:1158-1163`；九条正文 `:1112-1122`）

| 段 | 事件（进段） | 时间上限 | 生效哪几条 | 页面 |
|---|---|---|---|---|
| T1a | 项目从 T0 升级 | 第 1 个月末 | 2.1 判据 / 2.2 冻结 / 2.3 command≥1 | 3/9 |
| T1b | 第一个契约**通关**（通过+有牙+人签，`门2-判据.md:14`） | 第 2 个月末 | 加 2.4 三类输入、2.9 对齐表 | 5/9 |
| T1c | 契约数 ≥ 4 | 第 3 个月末 | 加 2.5 有牙有效期、2.6 跨契约、2.8 diff 上限 | 8/9 |
| T1 完整 | 契约数 ≥ 8 | 第 4 个月末 | 加 2.7 意图映射 | 9/9 |

段位不是一个数，而是「同一套九条里今天判哪几条」：`门2-判据.md:14` 明写「分母不是固定九，今天只判当前段生效的那几条」，`:25` 要求本轮记录必须读到「当前段位 + 生效 x/9」；`pilot-gate2-audit.mjs:201-219` 按段各算一次通过率。段表自洽由 `check-rot.mjs:88-102`（分子=累计生效、分母=§15.1 行数、并集=全部）+ `:399-407`（检查 12）机械核对；「门 2 有 N 条」由 `:409-425`（检查 13）核对，两处都带固定样例证明能红（`:427-448`）。

**1.2 为什么「事件」与「时间」必须同时存在**（`设计/02-规格.md:1156` 政策句、`:1169` 后果句）

- **只有事件**：进段事件（通关、契约数）全由写方自己的产出触发，写方只要不做第 4 个契约，段位就永远停在 3/9——段位成了写方可自选的豁免。
- **只有时间**：到点自动升段等于按日历加码，第 2 个月末一到就把 2.4/2.9 压上来，而第一个契约还没通关，人同时面对两件做不到的事，结果只能是门 2 长期红后被整条关掉（`:1148` 明令「不许配成警告」，关掉的反面就是长期硬红）。
- 合起来的语义才完备：**事件决定「何时可以进」，时间决定「最晚何时必须进」**。`门2-判据.md:14` 把它写成可执行顺序：「先看事件：事件到了才进段」；「事件没到而时间上限已过，门 2 直接判不过，不是『按那一段算』」，并禁止自创「视为已过首关」。

**1.3「超时未进段即判不过」防的是什么**（原话 `:1169`「防『永远停在最容易的那一段』」）

1. **停在低段 = 少判几条**：T1a 只有 3 条在挡，`:1197` 自认「七条在第 1 个月没有门禁」；没有上限，「不做大契约」就是合法状态。
2. **写方控制自己的考官**：三处进段事件都是写方产出，`:1169` 的额外反加固是「契约『存在』不算事件发生」——说明团队已预料「伪造事件」，时间上限是不依赖写方行为的最后一道闸。
3. **让「未生效」不等于「不存在」**：`:1168` 与 `门2-判据.md:29` 要求未生效条件仍进缺口清单，否则低段就变成「这些条不适用」。

---

## 二、谁在做类似的事：它们的「阶段」和我们不是同一件事

| 对象 | 它的「阶段」 | 状态存哪 | 谁推进 | 到期强制 | 与我们的差异 |
|---|---|---|---|---|---|
| **spec-kit** | 功能内的工序：constitution→specify→clarify→plan→tasks→implement→converge【池外：`jesseliberty.com/2026/09/20/spec-kit-phases`】 | 功能目录的 markdown 工件 | 手工调 `/speckit-*`；**短路径可跳过 clarify/checklist/analyze** | 无 | 阶段是「这一轮先后写哪些文件」，不是跨月的准入门槛；且没有「某阶段只判条件子集」的形态 |
| **OpenSpec** | 一个 **change 的生命周期** propose→apply→archive（池内 `26-…横评.jsonl` 第 4 行）；新增 `schema.yaml` 的 artifacts+`requires` 依赖图与 `apply.requires`【池外：`Fission-AI/OpenSpec docs-lab/reference/schemas/schema-yaml.md`】 | `openspec/changes/<id>/` 目录 | agent 写文件推进；`validate --strict` 只做结构校验 | 无（官方把「执行靠自觉」列为自己弱点） | 最接近的只是**工序依赖**，且完成判据是「文件存在」——池外原文：「OpenSpec checks whether the output exists. It doesn't read the file to decide whether the artifact is complete.」 |
| **gsd-core** | milestone 内的 phase：Discuss→Plan→Execute→Verify→Ship【池外：`open-gsd/gsd-core …/workflows/transition.md`】 | `.planning/STATE.md`（Current Phase / Status / Progress 是**落盘的位置量**） | `gsd-tools phase.complete` 改 STATE.md 才前进，带 plan-checker 与 phase gate | 无 | 方向相反：它是「工序做完才能前进」，我们是「到点被迫加约束」；且它是**进度**不是**条件子集** |
| **BMAD** | 角色流程 + **ticket 状态机**（draft/ready-for-dev/in-progress/in-review/built/done/blocked）【池外：`docs.bmad-method.org/build/autonomous-development-loops/`】 | 计划文件 frontmatter `status`/`blocked_at`/`blocked_reason` | agent HALT/mark 写状态 | 无；有 `blocked` 无 `overdue` | 状态机更细但都是**工件级**；横评也判它「没有机器强制」（池内 `26-…横评.md:106`） |
| **agent-os** | 无阶段，只有 standards 注入 + Shape Spec（池内 `26-…jsonl` 第 30 行） | — | — | — | 不同层，不构成对照 |

**一句话**：池里这些「阶段/phase/状态」都是同一轮工作内部的先后或进度；我们的段位是**跨月的准入门槛分期**——变的是「门 2 今天判几条」，九条本身不变。

---

## 三、结论：`局部替代`（逐子项）

| 子能力 | 能否替 | 依据 |
|---|---|---|
| 「阶段」这一概念、阶段清单、每段产物清单 | **能**，OpenSpec `schema.yaml` 的 artifacts+`requires`、spec-kit 的 `/speckit-*` 都比我们的段表细 | §二 |
| 阶段状态存哪、由谁推进 | **能**，OpenSpec 存 `openspec/`，gsd 存 `.planning/STATE.md` | §二 |
| 同一门槛按阶段分批复用一套条件、每段只判子集、**分母随段变** | **替不了**：池里分期的是**产物**，不是**判据子集** | spec-kit 的 gate 是 checklist 文件；OpenSpec 的 apply 判 tasks 勾选 |
| **「到期未进段就判不过」（太慢也判不过）** | **替不了**，见 §五 | 全池 + 四个主参考只有「没做完不许前进」 |
| 「未生效条件仍进缺口清单」 | 替不了（不生效≠不存在的显式化） | `:1168`、`门2-判据.md:29` |

---

## 四、若能局部替代：怎么接成「外部工具给阶段、我们给判定」

**接得上，职责边界天然干净**——我们的判定本来就是「读一组已知字段」的纯函数。

1. **阶段状态存哪**：存外部工具自己的（`openspec/changes/<id>/` 或 `.planning/STATE.md`），**我们不另存**，只读时解析。
2. **谁推进**：外部工具的 agent 命令推进（apply/archive、phase.complete）。写入权归它，我们不写它的文件。
3. **我们给什么**：一份**只读**的段位计算与判定，输入是四类现算量——①项目 T 档（T0→T1 升级记录）②有无通关证据（通过+有牙+人签三条件，`门2-判据.md:14`）③`contracts/` 的契约个数 ④当前日期与首轮日期。四类都能现算，不需要外部工具。
4. **最小对接契约**：外部工具只需暴露两个只读量 `stage` 与 `stageSince`（进入该阶段的日期），我们把它映射成事件信号；「当月是第几个月、该判哪几条」**仍由我们算**——外部工具的 `stage` 是工序位置，不是月度准入，照抄会丢时段语义。
5. **不可替代的必须留在我们这边**：「到点判不过」的输出形态只有两种——门 2 红，或本轮记录必须写「已过 T1a 期限」；`openspec validate` 的退出码语义（结构不合格）表达不了这个。
6. **推荐接法**：段位计算做成一个只读命令，输入外部工具阶段文件 + 本仓库契约目录与日期，输出「当前段 + 生效 x/9 + 是否已过期」；门 2 卡步骤 1 照旧只读这一行（`门2-判据.md:14`）。外部工具是**输入源**，不是判定者。

---

## 五、我们凭什么：「到点没进段就判不过」OSS 有等价物吗

**没有等价物**。逐个点名：

| 对象 | 它有什么强制 | 有没有「超时强制/判不过」 |
|---|---|---|
| spec-kit | 命令链、checklist、constitution 检查 | 无；阶段可跳，跳了也不红【池外：「The short path skips clarify/checklist/analyze for fast progress」】 |
| OpenSpec | `validate --strict` 把警告变失败；`requires` 挡 apply | 无；apply 只有 blocked/ready/all_done，**没有 overdue** |
| gsd-core | phase gate、plan-checker、不 verify 不许 ship | 无；`transition.md` 全是「Step complete when:」，不比较日期 |
| BMAD | ticket 状态机、HALT | 无；只有 `blocked`，没有「超时」这一态 |
| **CMMI**（池外） | 成熟度等级**累计**：Level 3 要求 Level 2 与 3 的全部目标达到（`ADA399907`：「At maturity level 3, an organization has achieved all the specific and generic goals of the process areas assigned to maturity levels 2 and 3」） | 无；规定「不能跳级累加」，但**没有「到期拿不到就判不合格」**，评级按需发起而非定期滴答 |
| **DO-178C**（池外） | SOI#1–#4 阶段参与评审，`RAPITA MC-WP-011`：「certification authorities require that each SOI is passed before a project can proceed to the next stage」 | **全池唯一的「阶段不得跳」，但仍不是我们这条**：它强制**前进方向**（没过不许往下），我们强制**速度方向**（太慢也判不过）。DO-178C 里慢只会一直停在同一阶段，不会自己变红 |
| **ISO 26262**（池外） | 阶段门 + 安全评估/生产核可 | 同上，只拦前进不拦停滞 |

**这条是本设计独有的**：它把「阶段」从**进度量**变成**准入量**，并把时间写成**判不过的理由**而不是提醒（`:1169`、`门2-判据.md:14`）。诚实记两笔：
- **机械部分缺失**：检查 12 只验段表自洽（`check-rot.mjs:88-102`），不读日期；`pilot-gate2-audit.mjs:201-219` 按段统计也不判过期。即「到点不过」目前只是卡文规则，**没有一条判据能红**。
- **措辞有一处待定**：段表头写「到点**强制进**」（`:1158`），约束 3 写「到点未进段**判不过**」（`:1169`）；`门2-判据.md:14` 取后者。同类卡—规格不一致已有先例（`V3\skill\04-复查发现.md:353-362`）。

---

## 六、风险：段位由外部工具决定，会不会与「状态现算」冲突

**会。冲突点在「谁是阶段的事实来源」。**

1. **「状态现算、不缓存、不落盘成结论」是硬规矩**：`V2\22-67问题防御矩阵.md:97`、`V2\12-与产品原文的差距对照.md:28`（`statusOf()` 每次现算，不缓存）、`V3\设计\02-规格.md:1529`；理由见 `设计/07-结论.md:118`。
2. **冲突一：外部阶段是「落盘的结论」**。OpenSpec 读下来是 blocked/ready/all_done，gsd 的 STATE.md 是一行位置量。当事实来源，判定就依赖一个别人写的、可能已经旧的缓存；而我们的合并信号（通关证据、契约数）本来可现算，改成读外部文件后，外部文件旧一轮就**安静地给错答案**。
3. **冲突二：双写会分叉**。外部工具与我们各写一份段位，时间基准不同（工具时间 vs 首轮日期起算），会出现「它说 T1b、我们说已过 T1a 期限」两条各自自洽的结论。
4. **冲突三：外部语义比我们松**。OpenSpec 的完成判据只是「文件存在」（池外 schema 文档 Completion 一栏），gsd 的 verify 也在提示词层；拿松口径当准入量，等于用别人的松口径替我们收紧的口径。
5. **三条缓解**：①外部工具只提供输入（`stage`/`stageSince`），段位与过期判定永远由我们的只读命令现算、不写回；②记录里写「现算结果 + 四个依据量的读数」（正是 `门2-判据.md:26` 要的「条条有读数」）；③在 `check-rot` 补一条能红的「到点不过」检查（首轮日期与今天之差 + 无进段证据 → 红），否则这条只活在卡文里。

---

## 附：覆盖自查

- **池内**：`26-…横评.md`（规格线/流程线表、盲区节、反证节）、`26-…横评.jsonl`（spec-kit/OpenSpec/BMAD/gsd-core/agent-os/spec-kitty 六条原文）、`D:\research-cand\readmes\`（26 份，全为上下文线工具，与段位无关，不构成对照）。
- **池外补四个**：OpenSpec `schema.yaml`（change 生命周期与 artifacts/requires/apply）、Spec Kit phases（第三方整理，官方 `spec-driven.md` 未直取）、DO-178C SOI（`ee-aero.com/glossary/soi-reviews/`、`rapitasystems.com/files/MC-WP-011`）、CMMI staged（`ADA399907`、SEI “Don't Use the Staged Representation”）、ISO 26262 阶段门（`artc.org.tw` 摘要）。均标【池外】，未在本机复跑任何工具。
