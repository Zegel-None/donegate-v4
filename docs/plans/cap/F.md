# F · 判方独立（换厂商模型 + 只读五类）+ 五项三值 rubric：能力对照评审

**证据口径**：我们的代码与文档全部 `file:line`。【一手】= 我读了对方的仓库原文/官方文档；【池外】= 不在 `参考/26` 的 60 个候选里；【实测】= 本机真跑过（仅当引号里明确写了出处时才标）；【推断】= 我基于以上事实的判断，未实验。
**被测材料位置**：判方线代码在 `DSH-ZegelUI V3`（`node-contract-judge/`、`skill/`、`设计/`），不在本会话工作目录 `DSH-ZegelUI V2`——V2 的 `scripts/checks/check-judge.mjs` 是另一件东西（`src/judge` 的五状态总账验收，231 行，无 `g02-renamed`）。

---

## 一、我们这块到底做了什么

**1. 为什么必须换厂商。** `设计/02-规格.md:642` 写死：「判方必须换模型。同一模型的盲区会在评审时被判成通过」。它被抬成入口条件而不是建议：`node-contract-judge/SKILL.md:16`「先换模型……同模型就停手并说明，退出码 `3`」，出口判据再说一遍 `:36`「与写方同一模型即失败」。`node-contract/references/判方材料包.md:11` 第三次复述。它跟 `设计/adr/007` 那条「自评结论只降一档采信」（`SKILL.md:55`）是同一根：写方给自己打分不可信，换模型是最便宜的独立性来源。
**但有一处必须指出**：`:642` 的「约 84% 的失败会重现」在这份规格里没有脚注、没有样本、没有数据出处（我在 `02-规格.md` 里只搜到这一处，别无引注）。这一条目前是**声称**，不是实测——见第六节。

**2. 为什么只能这五类。** `02-规格.md:50`（INV-14）：「`verify pack` 只许含五类……**只许含这五类，且五类必须齐**」。五类是判据原文（含 assertionId）、契约的 `scope` 与 `why`、完成声称的原文、`base..head`、运行输出。白名单而非黑名单是被明确写出来的：`判方材料包.md:16`「出现第六类即红。所以『§7.4 的表没列它』不等于『可以给』」。机器侧落成 `skill/check-reviewpack.mjs:32`（`第六类名`）、`:113`（`无第六类` 行）、`:31` 的八行判据。**为什么必须是这五类**：§7.4（`02-规格.md:635-640`）把「不给」侧定义为写方的计划、对话历史、思路草稿、其他契约内容——那四样恰好是能替换判方判断的东西；给判方一份「我认为我做完了」的叙述，它就会读叙述而不读 diff。第五类（完成声称）单列，是因为 V5「无越界」要拿它当被判对象，`SKILL.md:17` 明说「少了它 V5 没有判定依据」。

**3. 为什么 unknown 必须点名缺什么。** `02-规格.md:621-631`：`unknown` 的正当性完全来自契约，左列可填、右列是「不愿下结论 / 结论对写方不利 / 懒得读完」。落地检查在 `:631`：写不出缺哪份材料 → `invalid-abstain` → 退出码 3，「不许用『材料不足』代替『我不同意』或『我没看』」。理由在 `:598`：`fail` 与 `unknown` 的下一步动作不同（改代码 vs 补材料），压成一个「不过」就分不清。
**关键是第三值不是三值的全部，三值 + 退出码才成体系**：`02-规格.md:596`（无 fail 但有 unknown → 门 5 不过、退出码 3）+ INV-10（`:46`）「`1` 与 `3` 不许合并，`2` 不许降级」。`SKILL.md:26` 处理了规格里一处真冲突：§7.3 把「材料自相矛盾」列进可填 unknown 的左列，§八 又把它列在 `2` 下面——卡决定「按 §八 与 INV-10 执行（2）」，但该项仍照实写 `unknown`（G-02）。机器侧：`skill/check-judge.mjs:36-39` 审 unknown 有没有点名、`:70` 由作答推期望退出码、`:112-115` 的 `g02-renamed` 夹具专门钉住「按内容找材料、不按文件名猜」。

---

## 二、谁在做同一件事：逐个点名

| 对象 | 能否给出**三值判定** | 能否给出**材料白名单** | 判定 |
|---|---|---|---|
| **EGM goldfish**（`agents/*.md` 9 个人格，本地快照 `DSH-Workspace/elephant-goldfish-model`）【一手】 | **不能**。`skills/egm-review/SKILL.md:306` 的产出格式是「🔴 Blocker / 🟡 Major / 🟢 Nit」优先级标签，不是作答值；全套没有 pass/fail/unknown 三值（我搜遍 `agents/*.md` 与 egm-review，`verdict` 零命中） | **不能**，而且是**反向**：`egm-review/SKILL.md:71-74` 的 `GoldfishContext` 是「Reading list to establish the system baseline，可由调用方任意给」——输入由调用方定义，没有「只许这五类」的闸。`agents/zoom_out.md:12` 只要求「strictly read-only」（只读工具权限），读什么没管 | 同题不同病：共享「零上下文」这一味，缺三值与白名单 |
| **PR-Agent**【池内，`参考/26` §四 质量线】 | **不能**写进退出码。产出是问题清单 + 风险分级（`merged.jsonl → The-PR-Agent/pr-agent` 的 `what`）；`quality-notes.md:15` 明说「pr-agent/shippie/kodus/git-lrc 输出评论或 HTML 报告，exit 照旧 0——LLM 结论只能当建议级」 | **不能**。反而主动扩上下文：`参考/18-解法分册/F.md:92` 记它用「PR Compression」把 diff 压成能进上下文的表示，喂的材料比原 diff 更多，不是更少 | 方向相反：它做法是「给审阅者更多压缩过的上下文」，我们做法是「只给五类和 diff 原文」 |
| **reviewdog**【池外】 | **能，但不是语义三值**。`-fail-on-error` / 新版 `fail_level`（none/any/info/warning/error）让它在有发现问题时退 1，这是二值 box 不是三值；且 `reviewdog/reviewdog#907` 记录过「加了 tsc 错误仍退 0」的吞码案例——退出码纪律本身要配（[pkg.go.dev](https://pkg.go.dev/github.com/alexey-mercari/reviewdog@v0.10.1-0.20200514053941-928943b10766#2)、[issue #907](https://github.com/reviewdog/reviewdog/issues/907#1)） | **全是白名单做对了的那一半**：`-filter-mode`（added / diff_context / file / nofilter）就是「哪些行算进判定范围」的开关，`-diff` 能在本地只针对当前 diff 过滤 | **最接近的一件**：它做的是「材料范围可裁剪 + 范围外不产生噪声」，但它裁剪的是**行范围**，裁的不是**材料类别**，且不判语义 |
| **Danger JS**【池外】【池内 F4 备选】 | **不能**。`message/warn/fail` 里只有 `fail` 是阻断级（[danger.systems/js](https://danger.systems/js/)）；无 unknown 档，且历史 issue #250「Danger eats exceptions……exit code 0」说明连「跑不起来」与「判为否」都曾混一起（[danger-js#250](https://github.com/danger/danger-js/issues/250)） | **不能**。Dangerfile 是任意 JS，能读什么由作者决定；它守的是「流程例行项」（CHANGELOG、关联 issue、打标签），`F.md:150` | 已定位为「流程与例行项执行器」，与判方材料边界正交 |
| **CodeRabbit** | **不能**，且**并非开源本体**：开源前身是 `mahomedalid/openai-pr-reviewer`，2023-07 官方 README 明说在此基础上做商用版（[openai-pr-reviewer README](https://github.com/mahomedalid/openai-pr-reviewer#1)）；商用体默认不进 required checks（社区配置实例 `zephium/REPOSITORY.md` 明写「Leave CodeRabbit out of the required checks」，[链接](https://github.com/zephium-browser/zephium/blob/35c85b290027d9b8c1d30f058eaae1955e27114c/.github/REPOSITORY.md)） | **不能**，材料边界由厂商产品决定，用户不可枚举 | 商用黑箱，不构成对照项（只能当「业界存在这类东西」的旁证） |
| **GitHub Copilot code review** | **不能**。「Copilot always leaves a Comment review. It never approves a pull request or requests changes, so it does not satisfy required-reviewer policies and does not block merging」（[maester 规则库引 GitHub 口径](https://github.com/maester365/maester/blob/512a076de7bb173045a2ebe62b0493d613ddd0b5/tests/maester/azure-devops/Test.AZDO.1045.md)）；2026-09-01 起可开「approve」，仍是产品开关而非常判 | **不能**，而且反着来：官方文档说它读 head 分支上的仓库指令、agent 指令与 skills（[GitHub Docs](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/request-a-code-review/use-code-review?wt.mc_id=3reg_webpage_reactor)）——**越读越多**，正是 `参考/25` §五实测要堵的那个洞 | 与我们的白名单方向相反 |

**一句话**：池里 60 个 + 6 个池外对象中，**没有一个**同时给出「三值作答 + 材料白名单」。最接近的两件是 reviewdog（只做行级范围裁剪）与 openqodex（见第五节），两者都不判语义。

---

## 三、结论：**局部替代（明确哪部分）**

替代的是三块，全部只能进「写方自检 / 建议层」，不能进门禁：

1. **「零上下文评审」这一味** → 用 EGM 的 persona 原文 + 新上下文子代理（`08-试点读数.md:2469` 已经这么做过一次，见第六节）。
2. **「哪些行被检查过」** → reviewdog 的 `-filter-mode` + `--diff` 思路可借来收紧我们的 diff 覆盖面，但它替代不了 V2「可定位」。
3. **「确定性扫描的机械覆盖」** → openqodex 的 finder/verifier 结构（finder 只提带引用行的候选、verifier 逐条 confirm/refute、脚本验真与覆盖完整性，`quality.jsonl → openqodex/openqodex`）与我们的 V2/V4 同构，可当**材料侧的补充扫描器**。

**不可替代的**：五项三值作答、INV-14 白名单的机器审计、`invalid-abstain` 判定、退出码 0/1/2/3 四分。理由见第五节——这不是产品选择的结果，是结构问题。

---

## 四、怎么接

**（a）EGM persona 当「第二意见」，只进写方自检，绝不进复核包（INV-14）。**
- 接法：把 `agents/*.md` 当**提示词素材**取用，姿态抄 `egm-review/SKILL.md:30-70` 的 11 条执行约束（`:33` 默认压力测试、`:37` No Glazing、`:40` Critique First、`:46` 禁道歉），落点见 `参考/25` §七第一件（`25:120`）。
- **为什么绝不能进复核包**：persona 的产出是散文意见，一旦落盘进包，它就是「第六类叙述材料」，`check-reviewpack.mjs:113` 的 `无第六类` 行会红——不是我们要改判据，而是 EGM 的输出形态（`egm-review/SKILL.md:31` Artifact-First 要求大块产出必须写成文件）与 INV-14 天然互斥。**这一条有机器兜底**，不靠人记：任何 EGM 报告落到包里即红。
- 场景限定：只用在「写方自查『我这轮的夹具能不能红』」这一步——`08:2469` 实测的读数正是「persona 逼问『夹具能不能红』这一条最值钱」。

**（b）外部审查器只做「提示」，不做判定。**
- 已有先例可照抄：`参考/26` §八第 4 条「不给 pr-agent、shippie、git-lrc 这类只发评论的 LLM 审查器进退出码，它们的输出只当建议级」；`quality-notes.md:21`「门禁只认三源：sonarqube 质量门、mutahunter kill 阈、openqodex push gate；一切 LLM 评论降级为 2/3 级建议」。
- **硬边界要写进我们的卡**：外部审查器的输出若要进包，只能以「运行输出与退出码」这一类的身份进（第三类），且必须是**确定性命令的原始输出**（`判方材料包.md` 步骤 4「三份证据文件原样复制」）。LLM 审查器的评论没有退出码语义，进包即等于把叙述伪装成材料。

---

## 五、我们凭什么：四件同时成立，OSS 有没有一家做到

**逐条点名**：

| 要件 | 我们 | EGM | openqodex【池内】 | reviewdog【池外】 | Danger | pr-agent |
|---|---|---|---|---|---|---|
| ① 换厂商模型 | ✅ 入口条件 `SKILL.md:16` | ❌ 只换上下文不换模型（`agents/zoom_out.md:12`「Stateless Mindset」只说零历史） | ❌ 换进程不换厂商（`quality.jsonl`：独立 Claude Code/Codex 进程，仍同家） | ❌ 无此概念 | ❌ 无模型 | ❌ / ❓ |
| ② 只读五类 | ✅ INV-14 `02-规格.md:50` + `check-reviewpack.mjs:113` | ❌ 输入由调用方给（`egm-review/SKILL.md:71-74`） | ✅ 最接近：独立 reviewer 的输入是「未推送变更 + 确定性 scanner 结果」，范围封闭 | △ 只裁行范围 | ❌ | ❌ 主动扩上下文 |
| ③ 三值 | ✅ `02-规格.md:574` | ❌ 🔴🟡🟢 | ❌ confirm/refute 是二值 | △ 二值+int | ❌ message/warn/fail | ❌ |
| ④ unknown 必须举证 | ✅ `02-规格.md:631` + `check-judge.mjs:36-39` | ❌ 无 unknown 档 | ❌ | ❌ | ❌ | ❌ |

**结论：零家同时成立。** 最接近的是 openqodex（②✅，且它的「verifier 必须逐条 confirm/refute 并给理由」已经把「举证」的思路做出来了），但它 ①③④ 全缺——它不是reviewer 而是 gate。

**做不到的那几条，是结构问题还是产品选择？分开说：**
- **④「unknown 必须举证」是结构问题。** 三值里第三值的意义完全由「材料边界」给出（`02-规格.md:623`「`unknown` 的正当性完全来自契约」）。开源代码审查器的输入永远是**整个仓库**（reviewdog 读 linter 输出、Danger 跑任意 JS、pr-agent 读整个 PR），材料范围不封闭，就**不存在**「缺哪份材料」这个可判定的谓词，只能产生「我判不出来」或「我觉得还行」。要补这一条，得先让输入成为封闭清单，而这对通用工具是把它自己变成另一种产品。
- **①「换厂商」是产品选择+结构混合，且**OSS 侧就没有这层杠杆：多数工具默认「用一个模型审」，同厂商检出自审自过不在它们的客户抱怨里（它们的客户抱怨是「评论太多」「误报高」，见 `quality-notes.md:13`）。
- **②「只读五类」对我们成立，一半是结构问题、一半是我们敢不做通用产品**：通用工具无法放弃 PR 描述、讨论历史这些「上下文」，而 `check-reviewpack.mjs:18` 自己也承认它的机器边界——「把第六类塞进判据原文形状的文件里，这条机器判据看不见，由判方 V4/V5 挡，机器不装作能挡」。所以我们的②也是**机器挡一部分、判方挡一部分**的复合件，不是纯机器件。

---

## 六、风险与反证：把「声称」与「实测」拆开

**（1）EGM `egm_reviewer` 坏了——【实测，有出处】。** `08-试点读数.md:2469`：「**工具本身坏了**：`egm_reviewer` 报 `ctx.subagents.list is not a function`，两档都失败 → **本轮的 EGM 评审是用『新上下文子代理 + persona 原文』等效做的，不是 EGM 官方通路**，如实标注」。
- **对我们的直接影响（推断）**：第四节（a）的接法不是「以后再说」，是**当前唯一可行的那条**——官方通路已坏，persona 素材 + 自建子代理反而是被实测过的一条。反过来说，任何把 `egm_reviewer` 当「第二意见发生器」的方案都建立在坏掉的东西上。
- **隔离这一侧更要命【实测】**：`参考/25` §五（`25:77-87`）本机探针实测——子代理在项目目录启动就原样返回了 `AGENTS.md` 里的标记；`:87`「我们说的『零上下文判方』，在真正隔离的意义上并不成立。我们现有的 check-reviewpack 检查也查不到这种注入」。
- **四条不变量全成立也不等于「隔离成立」**：第五节那四件只覆盖「我们**给**了什么」，没覆盖「宿主**额外塞**了什么」。EGM issue #237 在 Codex/Antigravity 上漏的是同一类（`25:63-69`）。这一条是四件之外的**第五个缺口**，且用它来宣告「我们有四件 = 比 OSS 强」会夸大。

**（2）pr-agent 查出率 49% vs 裸模型 61%——【转述，非本机实测】。** `参考/26` §七（`26:110`）：「pr-agent 同内核的商用版查出率 49% 低于裸模型」；出处链在 `quality-notes.md:13`：safeguard.sh 用 240 个植入缺陷实测 Qodo Merge recall 49%（裸 Claude 基线 61%），1470 条评论中 268 条「看似有理实为错」，全场幻觉评论均值 18%；原始来源标为 [safeguard.sh 2025 field test](https://safeguard.sh/resources/blog/genai-code-review-tools-field-test-2025)。
- **它不是 pr-agent 的实测**，是「同内核商用版」的第三方实测；`参考/26` 自己也在 §六（`26:106`）说清「60 个候选没有一个在本机真装跑过」（readme 54 / source 6 / tested 0）。**标注必须写成【转述】。**
- **对我们的意义（推断）**：这条反证说的不是「别用 LLM 审查器」，而是「把 LLM 审查器当判定器」的做法会让最终准确率低于「什么都不加、直接问模型」——这正好是我们把五项判据交给**人 + 换厂商模型 + 材料白名单**而不是交给「又一个 LLM 评论器」的理由。但它同时也伤我们：如果我们的判方表现要归优于「裸模型读同样的包」，我们**没有对照数据**，`02-规格.md:642` 的 84% 也只是声称。温和的做法是：把它当作**待验证条目**登记，而不是在对外结论里当论据。

**（3）本文自身的反证（不留情）**：
- 判方线的「实测」全部停在「夹具能红」这一档。`check-judge.mjs:11-12` 自己写着「本判据只审**判定书对不对得上口径**，不判五项答得对不对——那要真判方」；`:33`「unknown 的『缺哪个文件』只判有没有点名，不判点得对不对」。`08:2469` 的 W16 jd 组 4/4 是唯一一次现场读数，样本 4。
- `check-reviewpack.mjs:18` 的诚实边界第二条禁止我们宣称机器能兜住全部第六类。
- 因此：**本文能证明的是「OSS 没有同款形态」，不能证明「我们的判方更准」**——后者没有任何对照实验，`02-规格.md:642` 与第七节的 84% 都应降级为待验证。

---

## 七、落盘结论（可执行的那部分）

1. **不整装** EGM / pr-agent / reviewdog / Danger / CodeRabbit / Copilot 中的任何一个作为判方替代——它们在第五节表格中 ①③④ 全缺或几乎全缺。
2. **接一段**：EGM persona 原文 → 写方自检的「夹具能不能红」逼问；终路由 `check-reviewpack.mjs` 的 `无第六类` 行守住。这是 `08:2469` 已实测过的那条路，不依赖坏掉的 `egm_reviewer`。
3. **借机制不借本体**：reviewdog 的 `filter-mode` 语义可用于收紧 V2 的 diff 覆盖面；openqodex 的「finder 只提带引用行 / verifier 逐条 confirm-refute / 脚本验真」可做 V2+V4 的材料侧补扫。
4. **补一个真缺口**（不是四件之一）：`参考/25` §五的标记隔离探针收进判方启动流程——判定前先问「你看到了什么标记」，答出即判隔离不成立、退回重开（`25:136` 第三件）。这一条把「四件成立」与「隔离成立」之间那个洞补上。

---

**【池外】补充清单**（不在 `参考/26` 的 60 个候选内）：`google/elephant-goldfish-model`（EGM）、`reviewdog/reviewdog`、`danger/danger-js`、`CodeRabbit`（@coderabbitai，商用非开源）、`GitHub Copilot code review`（商用）、`mahomedalid/openai-pr-reviewer`（CodeRabbit 开源自前身）。池内相关：`The-PR-Agent/pr-agent`、`openqodex/openqodex`、`SonarSource/sonarqube`、`codeintegrity-ai/mutahunter`。
