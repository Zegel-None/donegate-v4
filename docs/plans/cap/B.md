# 能力块 B · 判据必须有牙（门 3）— 开源池对照

严格只读，未改任何仓库文件。前缀省略：`V3\` = `D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V3\`，`S=` V3\设计\02-规格.md，`K=` V3\node-contract\references\门3-有牙.md。

## 1. 我们这块做了什么
**三档**（`S:430-436`）：A 手写改坏（读判据的 `breakPatch`：改哪个文件/哪一行/从什么改成什么，全语言）；B 变异算子（接 StrykerJS 这类工具，只覆盖它支持的语法）；C 回滚真实故障（从 git 历史找一条真实 bug 修复回滚掉）。**默认档 A**。
**11 个值来源**（唯一清单 `S:485-501`）：`killed/survived/no-coverage/compile-error/runtime-error/timeout`（`S:491-496`）+ `pending/ignored`（`S:499-500`）取自 PIT `DetectionStatus` 与 Stryker mutant states。
**自创 3 个**：`red-wrong-assertion`（`S:497`，失败的不是目标断言）、`restore-failed`（`S:498`，还原后哈希不一致，退 2）、`hollow-assertion`（`S:501`，**判据质量状态、不是变异体状态**）。
口径提醒：规格里只有 `red-wrong-assertion` 明写「本设计新增」，另两个标「本设计原有」——但三者在 OSS 里都无对应值。
`tools\classification.json:28-37` 的 A2 行只列 7 个（缺 `restore-failed`/`pending`/`ignored`），`S:487` 声明它是唯一清单的子集，**有意为之**；A1 行只要 `killed`（`:18`），`ignored` 不进分母（`S:266`）。
**「档 B 不与档 A 混算」的落法**：`S:567` 只要求页面分开显示两档有牙率，无字段级实现；但 `teeth` 落值形状带 `variant:"A|B|C"`（`K:17`），有就分算、没有就退 3。
**顺带发现一个待修 bug**：`K:17` 写 `status`，消费方读 `result`（`V3\skill\pilot-score.mjs:88-89` 的 TEETH 与 pilot-w15 的同名列表）——字段名分叉，不影响下判，但要单独开一条。
另：`V3\skill\pilot-w24-score.mjs`（85 行全文）**不读 teeth**，只算 G-09 哈希/scopeAck/段位；仓内无 `teeth` CLI（`K:16` 已声明按代演执行）。

## 2. 谁能做同一件事
| 工具 | 对应我们哪个值 | 档 | 证据 |
|---|---|---|---|
| **StrykerJS** 10.1.1（已装） | 上游值全覆盖 **8/8**：`Killed`→killed、`Survived`、`NoCoverage`→no-coverage、`CompileError`、`RuntimeError`、`TimedOut`→timeout、`Ignored`、`init`→pending | **B** | `V3\node_modules\@stryker-mutator\api\dist\src\check\mutant-status.js:3-10`；实跑产物 `V3\reports\mutation\mutation.json` 23 条 |
| Stryker `thresholds.break` | 不给 `teeth`，只给进程退 1 | B | `@stryker-mutator\core\dist\src\reporters\mutation-test-report-helper.js:135-141` |
| Stryker dry-run 空测试 | 退 **3**（`ConfigError`） | B | `core\dist\src\process\3-dry-run-executor.js:46` |
| **PIT**（Java） | 前 6 个值 + `NO_COVERAGE`；`TIMED_OUT` **算 detected**（与我们相反） | B | [DetectionStatus.java](https://github.com/hcoles/pitest/blob/master/pitest/src/main/java/org/pitest/mutationtest/DetectionStatus.java) |
| **mutmut**（Py3） | 另一套词：killed/survived/no tests/timeout/suspicious/skipped/segfault/not checked；**无** compile-error、runtime-error、ignored、pending | B | [\_\_main\_\_.py](https://raw.githubusercontent.com/boxed/mutmut/e1110fff43b8864802a07cadf5b54b73ab789aad/mutmut/__main__.py) 的 `status_by_exit_code`；`set_start_method('fork')`，Windows 须进 WSL |
| **cargo-mutants**（Rust） | 只有 4 个码：0 全杀/2 missed/3 timeout/4 基线本就红；无 no-coverage 明细 | B | [Exit codes](https://mutants.rs/exit-codes.html) |
| **cosmic-ray**（Py） | 逐 mutant outcome 进 SQLite，`cr-report` 读；无契约/档位概念 | B | [文档](https://cosmic-ray.readthedocs.io/) session/report 工作流 |
| **mutahunter**（池内唯一质量线候选） | 只有 4 桶：survived/killed/timeout/compile-error；**无** no-coverage、runtime-error、ignored/pending | B（仅一部分） | README 的 Mutation Coverage 输出 |
| —— 档 A / 档 C —— | **零对应** | A/C | 见第 5 节 |
池内其余 59 个（含 joern/codeql/sonarqube/qodo-cover）**全不做变异体**：`26-….jsonl` 60 行全文检索 `变异|mutation|Stryker|mutmut|cosmic` 仅命中 mutahunter 一行，`D:\research-cand\readmes\` 26 份 README 零命中。`qodo-cover` 是**测试生成**（刷覆盖率），方向与「判据能否被杀」相反，`jsonl` 已标「不适用」。

## 3. 结论四选一（逐档必答）
**总判：局部替代。** 能整体换掉的只有档 B 的「造变异体 + 定八态」，且**只能换 Stryker**（不是 mutahunter）；门 3 另一半（冻结哈希、还原核哈希、状态词白名单、分类落账）OSS 一件都不做。
- **档 A：局部替代 → 实质无替代。** 可替代的只有「跑一次/致红/还原」这套机制（我们已有）；替代不了 `breakPatch`——人针对某条 `claim` 写的定点改坏，没有算子能替人猜意图（`K:36` 已自述该取舍）。换掉档 A 即把「红在目标断言」降级为「红在某个算子点上」，`red-wrong-assertion` 随之失效。
- **档 B：完全替代（限造变异体+定态这一半），且应换。** 值域 8/8，增量、并发、按 test 的 `killedBy/coveredBy` 明细都强于手搓，2 秒出 23 个变异体（报告实测）。
- **档 C：无替代（结构上不存在）。** 见第 5 节三条理由。

## 4. 怎么接：`stryker run` → `teeth` 映射表
**口径：Stryker 只当档 B 的变异体来源，不当门 3 判定器。取报告，不取退出码。**
| `mutation.json` 的 `status` | `teeth` | 算数 |
|---|---|---|
| `Killed` | `killed`——**仅当** `killedBy` 含该判据的测试；`killedBy` 为空数组 → `runtime-error` | 算 |
| `Survived` | `survived` | 不算 |
| `NoCoverage` | `no-coverage` | 不算（比 survived 更差） |
| `CompileError` / `RuntimeError` | `compile-error` / `runtime-error` | 不算，不作证据 |
| `TimedOut` | `timeout` | **不算**（本项目保守口径，与 Stryker/PIT 相反，报告须注明「业界算 detected」） |
| `Ignored` | `ignored` | 不算，页面单列、不进分母 |
| `init`（生成未跑） | `pending` | 出现即判红 |
| 上表外任何字符串 | 不落值，**退 3** | UNKNOWN（`S:511` 规则一：不认识=判断不了） |
**词形警告**：报告里是驼峰单数（`Killed`/`NoCoverage`/`TimedOut`），我们是小写连字符；`TimedOut`→`timeout` **不能靠字符串归一化自动生成**，映射表必须写死，否则新状态会被静默透传成 `timedout`。
**失败语义（一律退 3，不是 1、不是 2）**：
1. `npx stryker run` 缺失/未装 → 3（跑不起来=判断不了，`S:668`）。
2. 退出码非 0 **且**报告不存在 → 3。**反例**：`thresholds.break` 触发时**退 1 但报告完整**（`mutation-test-report-helper.js:135-141`，报告先写后判分），所以「非 0 即失败」是错的，必须先查报告。
3. 报告缺字段（`files[*].mutants[*].status` 或 `framework` 块缺失，无法确认版本）→ 3。4. `schemaVersion` 不认识 → 3，不许按旧版猜。
5. `--tier` 非 `A|B|C`，或档 A/C 却要 Stryker 产出 → 3（拒绝执行）。
6. 只有还原核哈希不一致才退 **2**，而**这条必须我们自己的包装器做**：Stryker 跑在 `.stryker-tmp` 沙箱（`V3\stryker.config.mjs:16-17`），它不核原文件哈希。
7. 复跑不绿 → 标「不稳定」（`S:566`），**Stryker 不提供这一步**。
**接线前置（已具备）**：`stryker.config.mjs:11` 固定 `testRunner:'vitest'`，`V3\vitest.config.mjs` 只扫 `tests/**/*.test.mjs`。即**只有写进 `tests/` 的判据才有资格进档 B**；十二条零依赖判据**当前进不了档 B**（`V3\tests\hash.test.mjs:1-7` 注释就是这个取舍）。扩靶子的真实成本是「每条判据补一份 vitest 包装」，不是改一行配置。

## 5. 我们凭什么不能全换
**档 A 不能被换，是设计使然**：`breakPatch` 的语义是「这条 `claim` 的故障注入点在哪」，人针对承诺写；算子是在源码上穷举语法点，差的正是 `S:517`「能红 + 红在目标断言 + 对应现实会发生的缺陷」的第二条。工具不知道「目标断言」是哪一个，`killedBy` 只说哪些测试杀了它。**代价也如实记**：我们没有任何工具校验 `breakPatch` 是否真落在目标断言的覆盖路径上。
**档 C 结构上 OSS 做不到**：①输入不存在——需要「本仓库已修复的真实 bug」，通用工具不认识你的 git 历史里哪次是修复；②判定不存在——回滚后工具只能报「红了」，报不出「红的是不是应该红的那条 claim」；③样本稀缺——`S:434` 也承认成本最高，前期可能一条修复都没有。
**有人会拿 `cargo-mutants --in-diff` / Stryker `--diff` 说这也是基于真实改动——不是**：那是基于**本次改动的 diff** 造变异，不是回滚**历史上已修复的故障**，语义相反（前者防「这次改动没测到」，后者问「上次那条 bug 若复发抓得住吗」）。
**还有一个不肯换的理由是口径**：`timeout` 我们算无牙、Stryker/PIT 算 detected（`S:458,462-476`）。接了 Stryker 又不转换，有牙率会立刻虚高（口径放宽）。**这条转换必须由映射表强制，绝不许拿 Stryker 的 mutation score 当结论。**

## 6. 风险与反证（区分「声称」与「实测」）
**【实测·本机】能跑**：`V3\reports\mutation\mutation.json`（2026-11-20 08:46）23 个 mutant、全 `Killed`。
**【声称·无落盘证据】首次 86.96%（20 killed/1 survived/2 no-coverage）→ 补 4 条测试后 100%**：报告里**只有最终那次**，首次分数只存在于 `V3\tests\hash.test.mjs:21,28` 两行注释。按 AGENTS.md「没有实测的不写成已验证」，**这段标「作者转述」，须重跑一次首次分数才能升格**。
**【实测·本机】Stryker 有两个静默通过口子**：不设 `break` 时分数再低也退 0（`mutation-test-report-helper.js:148`「Won't fail the build no matter how low your mutation score is」）——我们配的 `break:70`（`stryker.config.mjs:18`）**与我们任何一条 `claim` 无关**，不是门 3 的门；一个变异体都没杀掉时默认不报错（`disableBail:false` 只是不提前退出）。**只认退出码 = 漏判。**
**【实测·本机】运行器依赖是真的**：`stryker.config.mjs:11` 依赖 `vitest`，`V3\package.json:13` 为此新增 `vitest` + `@stryker-mutator/vitest-runner`；靶子语言锁死在 JS/TS（`S:433` 已写「只覆盖它支持的语法」），JSON/Markdown 类改坏点永远靠档 A。代价二：`package.json:6` 称「十二条判据仍零依赖」，仓库现在有**两套测试体系**（`skill/*fixtures.mjs` 与 `tests/*.test.mjs`），`hash.test.mjs:3-7` 称这是「刻意的冗余」——**冗余成立的前提是两边不同时改松**，只维护一边时档 B 的结论就不再代表档 A 的判据。
**【AGPL 传染·mutahunter 不可接，且否决理由比许可更硬】** AGPL-3.0、305★（`26-…jsonl` 该行，`depth:"readme"`，反证栏「未搜反证」）。AGPL 第 13 条对「网络提供服务」也要求开放，接成门禁等于整仓须按 AGPL 发布 → **只能抄思路，不能引依赖**。更硬的理由：它只有 4 个桶，8 个变异体状态里有 2 个（no-coverage/runtime-error）给不出；其卖点「语言无关」对我们是负价值——判据就是 JS。
**【LLM 造变异体的不确定性】** 池里称「kill 阈值可直接映射退出码 0/1/2/3」（`26-…jsonl` 的 `fit`，`depth:"readme"`，**无实测**）。按 README 输出反推：**不可复现是结构性的**——同一代码两次跑，LLM 生成的变异体集合不同（示例仅 7 个 mutant，含 1 个 compile-error，并打出「Total Cost: $0.00060」即每次花钱）。门 3 要求「同一条判据、同样的改坏、`teeth` 落同一个值」，不可复现的变异体 = 不可复现的判定，直接与 `S:442-447` 的一次性同步流程冲突。另：`26-….md:104` 明写 60 个里 `tested` 为 **0**，池内「能替代」的说法没有下机验证支撑。
**【反证·等价变异体会让我们误判「无牙」】** Stryker 有 [Equivalent mutants](https://stryker-mutator.io/docs/mutation-testing-elements/equivalent-mutants/) 专页教人手动标 `ignored`。而 `S:501` 的 `ignored` 语义是「**人**显式放弃这条判据」——同一字段两种语义。**映射时只认人显式写下的 `ignored`，不许把工具的等价判定透传**，否则会造出「判据无牙」的假警报。
**【反证·别人踩过的退出码坑】** 某 CI 把 `cargo-mutants` 退 3 当「只有 timeout」（[strata-core#3225](https://github.com/stratalab/strata-core/issues/3225)），实际 `src/outcome.rs` timeout 优先于 missed，「有漏网的 PR 照样通过」。教训直接适用：**必须读报告逐条映射，不许读退出码反推**——这正是第 4 节第 2 条的设计理由。
**【池外补充】① cargo-mutants 的 `mutants.out` 目录 + `--in-diff`**（[文档](https://mutants.rs/mutants-out.html)）：只测 diff 波及的变异体、逐 mutant 落日志。我们**当前没有**（`stryker.config.mjs` 未开 `--incremental`、未设 `--diff`），靶子一扩就从 2 秒变分钟级，须提前定。
**【池外补充】② mutmut 的 `suspicious` 状态**（`35:'suspicious'`）：对「红了但不是断言失败」给了独立值，**恰是 `red-wrong-assertion` 想表达的一半**，且比我们更保守（单列不并入 killed）——**值得抄进状态词讨论，不能直接搬**：它判「不确定为什么红」，我们判「红的不是目标断言」，后者更精确、前者是超集。

## 7. 一句话落账
档 B 换 Stryker（已装已实测，值域 8/8），**只取报告不取退出码**，映射写死、表外值退 3、还原核哈希与复跑由我们的包装器做；档 A 的 `breakPatch` 与档 C 的回滚真实 bug **没有任何开源替身**，一旦替换，「红在目标断言」就没人守了。
