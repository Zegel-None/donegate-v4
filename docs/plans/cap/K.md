# K · 缺口清单 + 一步一契约 + diff 行数上限（门 2.8）— 能力对照

**对照员**：cap-k-gaps。**性质**：只读评审，未改动 V3 任何文件。**代码根**：`D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V3`（下文 `file:line` 均相对它）。
**判定深度**：我们的实现=source（逐文件读）；候选池=readme（`D:\research-cand` 抓取时点 2026-11-20）；池外=web 检索文档，非本机实测。

---

## 1. 我们这块到底做了什么

**缺口清单从哪来：现算。** 没有 `gaps` CLI。`门0-起手.md:27` 写死：「**纯技能版没有 gaps CLI**——按 §八 的语义从材料**现算**缺口清单……不许因工具跑不了而跳过本条，也不许把它记成「通过」」。四类计入口径也在这一行：①没做过有牙实验的判据与实验无牙的判据 ②未验证 ③孤儿契约与功能 ④未勾的对齐表。它要求判定里**写明「现算」与所依据的材料**——即清单本身不可落盘、不可是缓存的旧结果。

**排序按什么。** `设计/02-规格.md:1498-1502`（§17.3）：`✗ 未通过 → ◐ 无牙 → ○ 未验证 → ⬤ 通过 → ∅ 过期`，理由一句：「**打开就是待办**」。`门0-起手.md:28` 只取**前 3 位**做 0.3 的比对，所以排序不是装饰——它决定哪三个契约本轮算「在缺口里」。

**`skipReason` 是什么语义。** `门0-起手.md:29-30`：`contract.json` 的**顶层可选字段** `skipReason: string`，**非空即「通过」，为空记「未通过」**；且「本条只判有没有，不判写得好不好」。它是一张**写明理由的例外票**，把「随手挑最容易的契约」堵死，同时允许「它卡住了别人所以先做它」。合起来 0.3 是**双条件**：命中前 3 位 **或** 写了 skipReason；两者都没有即不过。

**diff 上限为什么只算代码行。** `02-规格.md:1121`（门 2.8）只累加 `.ts/.tsx/.js/.mjs/.cjs/.jsx` 的加行；`:1180-1193` 给实测：本仓库 81 次提交，按总加行 >400 拦下 28/81=35%，其中 **12 条纯文档提交**被误拦，**误拦率 43%**；改成只算代码行后 11/81=14%，**误拦 0 条，误拦率 0%**。原文结论：「**文档的加行数完全不携带风险信号**」——被误拦的 12 条加行从 5,181 到 98,985，全是 `docs:` 提交，没有一条是「一次改太多代码」。代价如实写：拦截率从 35% 降到 14%，降下去的全是误拦。

**一步一契约的派工侧。** `skill/06` 无 D2 条目可引（已核，`skill/` 下无 D2 正文）；派工侧的实际约束是 `skill/03-子代理派工模板.md:32`：**有疑问只能在卡已给出的处置里选一个执行**、不许自创折中、做完继续不停等 lead；`:51` 复查要求「逐份核一条具体声称——『只做了一个契约』拿到盘上核对，**只认盘上事实**」。**诚实的缺口**：我没有在 03/07 里读到「一次派一个契约、超了就拆」的**成文上限**——「一步一契约」目前是门 2.8 的 `maxDiffLines` 在代码侧兜，外加 `02-规格.md:1205` 明写 F1 第 1 个月只有「一次会话一个契约（流程约定，不是门禁）」的**自觉强度**。

**文档侧的状态自洽。** `tools/check-rot.mjs:82-102` 从 §15.1 表里数出门 2 条数（不写死），`segCheck` 校验 §15.5 四段段标「分子=该段累计生效条数、分母=§15.1 行数、四段并集=全部条」；`:455-502` 用**固定样例**证明这些正则真的能红（不依赖文档碰巧有可检查对象）。它就是「未生效的条件必须列进缺口清单」（§15.5 约束 2，`02-规格.md:1168`）在文档层的机器化：段表少写一条、分母写错，即红。

---

## 2. 谁在做同一件事

| 对手做法 | 对应我们哪条 | 对应程度 |
|---|---|---|
| **Beads `bd ready`**：只列无未关闭阻塞依赖的议题，「Excludes in_progress, blocked, deferred, and hooked issues」 | 0.3 的「取前 3 位」（`门0-起手.md:28`）+ §17.3 排序顶层 `✗ 未通过` | **部分同构**：都把「现在能做的」推到眼前；差异见 §4 |
| **Task Master `next`**：`tasks.json` 里按 `dependencies:[2,5]` 选「eligible」下一任务，依赖在 `show` 里带 ✅/⏱️ 指示 | 同上，与 0.3 / §17.3 同层 | **同层但更弱**：按 id 数组判依赖，无四类依赖、无 gate |
| **Danger `fail()/warn()`**：`danger.github.pr.additions + deletions > threshold` 即 `fail("This PR size is too large...")` | 门 2.8（`02-规格.md:1121`） | **规则骨架同构**，但口径相反：它默认数 PR **总加删**，我们实测那口径误拦 43% |
| **`ngrok/pr-size-labeler` / Prow PR-size 类**：按改动行数打 `size/XS..XL` 标签，**排除 `.gitattributes` 标 `linguist-generated` 的文件** | 门 2.8 的「只算代码后缀」 | **按文件类型排除**这一思路与我们同向，但用途是**贴标签不进退出码**——不拦，只标注 |
| **GitHub Projects 内置 workflow**：`item added→Todo`、`closed→Done`、`auto-archive` | 缺口清单的「未验证/未勾的对齐表」 | **不对应**。它只有 Status 字段流转，**没有依赖、没有 ready、没有缺口数**（官方 automations 文档只列 added/closed/merged/reopened 触发） |
| **`check-rot.mjs` 段表自洽** | 无对手：池里没有「文档声称的门禁条数 vs 实际条数」的核对件 | **无替代** |

---

## 3. 结论

**局部替代。** 明确三块：

- **任务图/依赖图 → 可给 Beads（首选）或 Task Master。** 我们这块本来就没有独立的依赖图实现：孤儿契约/孤儿功能由 `skill/check-orphans.mjs:48-58` 两向计数得出（①契约没挂功能 ②功能声明了没做），是**图的静态一致性检查**，不是带阻塞边的执行图。这一层让出去没有损失。
- **diff 上限 → 规则可给 Danger。** 门 2.8 的判据形态就是 Dangerfile 里一行 `if (linesAdded > 400) fail(...)`，重写无价值。
- **不能替代的**：缺口清单的**口径**（四类现算 + §17.3 排序 + skipReason 与前 3 位的双条件）、**未生效条件必须列进缺口清单**、**文档计数/段表自洽**（`check-rot.mjs` 全池无对应）。

---

## 4. 若局部替代，我们还剩什么必须自留

**必须自留：缺口必须现算、不许落盘。** 理由是三个对手的**状态都是落盘文件**，而落盘状态与「现算」在语义上不是一回事：

- Beads 把议题存 `.beads/` 并同步 `issues.jsonl`，官方文档写「`.beads/*.jsonl` - Source of truth (git-tracked)」（[Git Integration](https://beads.gascity.com/reference/git-integration)、[commit 5c97927](https://github.com/gastownhall/beads/commit/5c979275a2de12a2e28b00478576613b6775a6fb)）——**图是权威源**。
- Task Master 的权威源是项目根的 `tasks.json`（`status: pending|done|deferred`，依赖是 id 数组）——**状态是存档**。
- 两者共有的失效模式正是我们要防的：**图上写「未关闭」，于是它进 `ready`；但判据的牙其实过期了、实验其实没抓过 bug、对齐表其实没勾。** `bd ready` 的输入只有依赖与 status，它**结构上无法**感知「这条判据有没有做过有牙实验」。

我们这四类缺口（`门0-起手.md:27`）没有一类能在 issue 的 status 字段里表达：`◐ 无牙`（`02-规格.md:1491`）不是 open/closed/blocked 之一；`∅ 过期`（`:1494`）是时间推出来的，不是人工写进去的；「未勾的对齐表」（`:1141` `judgment` 初始 null、必须人勾）连任务都没有。所以：**图可以外包给 Beads 用来看依赖与顺序，缺口清单必须每次从 `contracts/` + `teeth` 时间戳 + `alignment.json` + `functions/` 现算**，且 0.3 的判定要写明「现算」与依据的材料。

**次必须自留：skipReason 与前 3 位的双条件。** 三项候选都没有「跳过要有书面理由」这个概念——Beads 的 `bd dep` 可以删依赖、Task Master 可以把 status 设 `deferred`，两者**都没要求写理由就会被接受**，而且都是持久化状态（删了就没了痕迹）。我们的 `skipReason` 是**每次判定时读契约文件、当场判空非空**，且「只判有没有」（`门0-起手.md:30`）。

---

## 5. 我们凭什么：INV-12 与「未生效条件必须列进缺口清单」OSS 有没有

**结论：都没有。而且不少工具只显示「还剩多少任务」——那正是 INV-12 明令禁止的形态。**

- **INV-12**（`02-规格.md:48`）原文：「缺口的数量只增不减，**不许被任何数字抵消**」；判法：**有缺口时总账必须显示缺口数，不许只显示通过数**。同类 INV-17（`:53`）要求孤儿「进缺口清单」。
- **Beads**：显示的是 ready 数与各 status 计数，关闭一个即减少；**没有「缺口数不得被完成数抵消」的任何机制**。`bd close` 之后该议题从缺口里消失——这正是 INV-12 要防的「用完成数把缺口数洗掉」。× 无。
- **Task Master**：`status: done` 后即从 `next` 里退出；`deferred` 更是把它挪出视野。× 无。
- **Danger**：一次 `warn`/`fail` 的集合，PR 合完就没了，**无跨轮累计的缺口概念**。× 无。
- **GitHub Projects**：Status 列 + 「Done」自动流转，本质是**看板**；官方 automations 文档列的全是「关闭→Done」「合并→Done」。`Done` 越多看板越干净。× 无，且形态与 INV-12 相反。
- **「未生效条件必须列进缺口清单」（§15.5 约束 2，`02-规格.md:1168）**：Requires **时间维度 + 门禁维度两张表**并证明你「还没生效」——Beads/Task Master/Danger/Projects 都不区分「未生效」与「已完成/未完成」。我们的实现是三处联锁：`02-规格.md:1162-1169` 的段表（2.8 要到 T1c 才生效）、`check-rot.mjs:82-102` 的段表自洽（分子分母必须对得上、四段并集必须覆盖全部条）、`:403-407` 段表四段存在性。**「未生效」在我们的机器里是一个必须被数出来的数，在 OSS 里是一个不存在的概念。**

---

## 6. 风险：Beads 写 `.beads/` 进仓库，与「状态现算不落盘」冲突吗

**会冲突，且不是风格冲突，是权威源冲突。**

- 事实：Beads 的项目本地模式把 `.beads/` 放进仓库并 git 跟踪，「Project-local (`.beads/`): Project-specific work, git-tracked」；`issues.jsonl` 是 source of truth，`.db` 才 gitignore（[commit 5c97927](https://github.com/gastownhall/beads/commit/5c979275a2de12a2e28b00478576613b6775a6fb)）。社区甚至为「`.beads/export-state` 该不该进 git」开过 issue（[#1811](https://github.com/gastownhall/beads/issues/1811)）——说明它的落盘面比想象的宽。
- 冲突点：`02-规格.md:48`（INV-12）要求缺口数是**被显示的、不可被抵消的**；如果 `.beads/issues.jsonl` 成为第二份权威状态，就出现**两个来源说同一件事**。池里 `06` 的 D2 首选正是 Beads（`skill/01-生产计划.md:32` 的 D2（beads）；`:40` 的 D2「现状只能有一个来源」）——**这两句是同一个 D2 的两面：选 Beads 看依赖，就同时欠下「不许让 `.beads` 变成第二权威」的账。**
- 可接受的最小接法（不改我们的现算条款）：`.beads/` **只当依赖图的容器**，只读、唯一写入口是「从 `contracts/` 推导依赖边」的那一步；**缺口清单永不读 `.beads/`**。门 2.8 的判定仍以 `git diff --numstat` 现数（`02-规格.md:1121`），不读 Beads 的 status。
- **与 Danger 的同类风险**：Danger 需要 PR + CI + GitHub 侧凭据（`danger ci` 跑在 CI 里），本机单人会话没有 PR 对象；`maxDiffLines` 判的是 `git diff --numstat` 的工作区口径（`02-规格.md:1121`），**不是 PR 口径**。若接 Danger，必须另起一条「PR 体积」判据，不能拿它冒充门 2.8——否则会重犯 §15.1 删 2.3 的老错：**同一个字段/判据名承担两个含义**（`02-规格.md:1106`）。
- **`check-rot.mjs` 的连带风险**：段表自洽（`:82-102`）从 §15.1 表里**动态数条数**。若把门 2.8 的判定外包给 Danger 而**保留 2.8 这一行**，段表仍自洽；一旦为了「交给 Danger」把 2.8 从 §15.1 删掉，`ACTUAL.门2条数` 变 8、§15.5 四段的分子分母与「四段并集覆盖全部条」必须在同一次改动里一起改，否则 `check-rot` 直接红。这是外包时必须先付的机械成本。

---

## 7. 【池外】补充（本次新检，非池内证据）

- **【池外】Beads（`bd`）**：池内**无**。`04-调研` 的 `merged.jsonl` 无 beads 条目。证据：`bd ready` 的定义与排除项（[bd ready 文档](https://mintlify.wiki/steveyegge/beads/cli/ready)）、四类依赖与 gate（[Dependencies and Gates](https://beads.gascity.com/core-concepts/dependencies)）、`.beads/` git 跟踪（[Git Integration](https://beads.gascity.com/reference/git-integration)）。
- **【池外】Danger JS**：池内**无**。`fail/warn`+`pr.additions` 形态见 [Danger JS 首页](https://danger.systems/js/) 与[社区最大 PR 规则例](https://stackoverflow.com/questions/65397239/exclude-files-from-danger-js-addittions-and-deletions/74887259)。
- **【池外】`ngrok/pr-size-labeler` / Prow PR-size 类**：池内**无**。[pr-size-labeler](https://github.com/ngrok/pr-size-labeler) 明确「excluding files marked as `linguist-generated`」——**按文件类型排除**与我们 §15.1 同向；但它只打标签，不进退出码。
- **【池内】Task Master**：`D:\research-cand\flow.jsonl:9` 与 `spec.jsonl:6`，28,427 星，`verdict: 可选`，**许可 MIT+Commons Clause（API 显示 NOASSERTION，非 OSI）**，`pushed 2026-04-28`，`depth: readme`。照抄代码前先过许可关。
- **【池外】GitHub Projects**：池内**无**。内置 automations 只有 added/closed/merged/reopened 流转（[GitHub Docs](https://docs.github.com/ko/issues/planning-and-tracking-with-projects/automating-your-project/using-the-built-in-automations)），**无依赖、无 ready**。
- **未实测声明**：Beads、Danger、pr-size-labeler、GitHub Projects **均未在本机安装跑过**（tested=0，与池内 60 个同档）。本报告只证明它们声称什么，不证明接进 DSH 后的实际行为。

---

## 8. 一句话结论

缺口清单**不能**被任何 OSS 替代（四类现算 + §17.3 排序 + `skipReason` 双条件 + INV-12 不许被数字抵消 + 未生效条件必须列清单，三项对手全无）；**依赖图与 diff 阈值可以外包**（Beads / Task Master 管前者的图、Danger 管后者的规则），外包的先决条件是：**`.beads/` 不得成为第二权威，门 2.8 的 `numstat` 现数口径不得被 PR 口径顶替，删 2.8 时 §15.5 段表与 `check-rot` 必须同批改。**
