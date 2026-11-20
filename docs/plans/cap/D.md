# 能力块 D · 五状态 + 六栏总账 + 通过四分（A1–A4）对照评审

> 严格只读评审。仓内路径相对 `D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V3\`（任务里的 `...\` 指这里）。
> 标签：【声称】来自文档/README；【实测】本机跑过或读了源码；【池外】不在候选池，另行检索。

## §0 先说两件核对结果

1. **权威文件在 V3，不在 V2 工作区**：`tools/classification.json`、`tools/verify-spec.mjs`、`node-contract/SKILL.md`、`node-contract/references/模板-总账.md`、`设计/02-规格.md` 五份齐全，均在 `DSH-ZegelUI V3\` 下。
2. **判据实跑通过**【实测】：`node tools/verify-spec.mjs` → `RESULT: PASS`，退出码 0；含「互斥（18 种组合）/穷尽（每种组合都命中一行）」与三条复审差异样例。

## §1 我们这块到底做了什么

- **五个状态词**：`未验证、通过、未通过、过期、无法判断`（`node-contract/SKILL.md:27`）。`通关` 不是第六个状态，是挂在「通过」上的标记。§3.3 还定了取最差档：`无法判断 > 未通过 > 过期 > 未验证 > 通过`（`02-规格.md:207`）。
- **第六栏「不稳定」为什么占分母**：绿红绿是**同一判据的多次运行**，既不是稳定通过也不是稳定失败；单列是因为它本身是缺口信号，要人去看；但它**确实占一个分母位置**，否则「六栏之和 = 分母」（INV-16）就断了（`02-规格.md:289`、`:335-338`；`模板-总账.md:14`）。
- **「通过 A」与「通过数」为什么是两个数**：`通过 A = A1+A2+A3+A4`（跑绿了多少条，**状态计数**）；`通过数 = 只等于 A1`（多少条的绿值得信，**可信计数**）。表见 `02-规格.md:242-247`，定案见 §3.5 定案 B（`:320-329`）。两者同名两义被专门堵口。
- **A1–A4 有顺序**：`classification.json:4` 写「matchOrder：从上到下，第一条命中即止。**顺序本身是规则的一部分**」。A4 置顶（`classification.json:7-12`）是唯一的**可算数否决位**：一条绿值一旦待重验，无论有牙与否都出「算数」。顺序写反的后果 `模板-总账.md:52` 给了算例三：子数加总仍然对（3+1+0+0=4=通过 4），但待重验被吞成算数——**加总抓不到，只有顺序复判抓得到**。上一版正是「四谓词各写各的、没规定优先级」，三处重叠/遗漏（`02-规格.md:277-285`）。

## §2 谁在做同一件事（逐个点名，含能表达我们哪几栏）

| 对象 | 它的语义（证据） | 能表达我们哪几栏 | 表达不了 |
|---|---|---|---|
| **SonarQube Quality Gate** | 一组「度量 ≥/≤ 阈值」的条件，结果 pass/fail；默认只看新代码；`sonar.qualitygate.wait=true` 阻塞流水线（[Sonar 官方](https://docs.sonarsource.com/sonarqube-server/quality-standards-administration/managing-quality-gates/introduction-to-quality-gates)）【池外】；池内条目见 `参考/26-横评.md:58` | **只能填「一条聚合答案是 pass 还是 fail」**，不能填任何一栏。它的 gate 是**阈值装配**（`condition` 对 `measure`），不是**逐义务状态**；阈值本身可以随时改，改阈值不改证据 | 未验证/过期/无法判断/不稳定全无；A1–A4 全无 |
| **JUnit XML** | `testsuites → testsuite → testcase`，失败挂 `<failure>/<error>/<skipped>`；**描述一次运行**，「跨运行看哪个测试忽红忽绿，是要你自己加的部分」（[Mergify](https://mergify.com/learn/junit-xml)）【池外】 | 只填「通过/未通过」的逐条原值（即 `run` 字段）；现代扩展有 `<rerunFailure>/<flakyFailure>` | 无「过期」概念（它只有材料快照，没有判据-材料同源性）；无「无法判断」独立态（error 与 failure 并列但不是同一个问题）；**跨运行不稳定不是格式的一部分** |
| **CTRF** | 每条 test 的 `status` 必填且闭集五值 `passed/failed/skipped/pending/other`；`summary` 必填 `tests/passed/failed/pending/skipped/other`；可选 `flaky` 布尔与 `retryAttempts`（[CTRF status](https://www.ctrf.io/docs/specification/status)、[summary](https://www.ctrf.io/docs/specification/summary)、[test](https://www.ctrf.io/docs/specification/test)）【池外】 | 是这批里最接近的：逐条 `status` 填「通过/未通过」；`flaky` 布尔**可以充当「不稳定」栏的输入** | `flaky` 的定义是「最终 passed 且之前失败过」——**这是「有重试且末次绿」，与我们的「连续三次各不相同」不是同一谓词**；无未验证/过期/无法判断；五值闭集与我们的五词**同名不同义**（它的 `skipped/pending` 在我们这边根本没有对应栏） |
| **覆盖率报告 / 变异测试** | 覆盖率给「行被执行过」；变异给「杀没杀掉」（`参考/26-横评.md:94` mutahunter；`02-规格.md:491-496` teeth 取值出处也点 PIT/Stryker） | **能填 A1/A2 的输入 `teeth`**——这是四分子数里唯一有业界成熟对应物的字段 | 给不了 `pendingRecheck`（那是材料指纹新鲜度，见 `02-规格.md:958` §11.2）；给不了 A3（「从没做过实验」只有我们这种「字段缺省即 A3」的约定能表达）；给不了 A4 |
| **Allure** | 每条 test 五个状态：`Passed/Failed/Skipped/Broken/Unknown`（[Allure test statuses](https://allurereport.org/docs/test-statuses/)）；导出指标里 `launch_status` 是 `failed/broken/passed/skipped/unknown` 五个标签；`launch_retries` 单独统计（[Allure 导出](https://allurereport.org/es/docs/export-metrics/)）【池外】 | 「通过/未通过」逐条 + `Unknown` 约等于「无法判断」 | `Broken` 与 `Unknown` 的边界是「测试出来的问题 vs 不知道」，**不是**我们的「材料读不出来 vs 判方看得到但不同意」；无过期；重试数是**计数**不是**状态**，它不告诉你「这条该放哪一栏」 |
| **OpenMetrics** | 指标族：`# HELP`/`# TYPE` + 样本行，类型 `counter/gauge/histogram/summary/stateset/info/unknown`（[规范](https://raw.githubusercontent.com/krajorama/OpenMetrics/refs/heads/main/specification/OpenMetrics.md)）【池外】 | **六栏只能是六个 gauge 样本名**（`nc_pass`、`nc_fail`…）。能搬运**数字** | **表达不了「六栏之和必须等于 N」这条不变量**——规范里没有任何 sum-must-equal 约束，类型系统里也没有「这些样本属于同一个分母」的关系。也表达不了顺序规则（§3.4.1） |
| **测试隔离区 Quarantine** | 「忽红忽绿的测试必须从分母里拿出去，因为它污染整个套件的可信度」（[kubevirt quarantine](https://raw.githubusercontent.com/kubevirt/kubevirt/1952c4f37145f89a7e1c03c61c8750042561d839/docs/quarantine.md)）【池外】 | **表达了同一问题的相反答案**：它把不稳定**移出分母**，我们把不稳定**留在分母**（`02-规格.md:338`） | 它要的是「让 PR 能过」，我们要的是「让人看见」——目标函数不同，不可互换 |

**候选池本身的覆盖**：`参考/26-横评.md` 四线 60 个项目，质量线 16 个的代表是 pr-agent/sonarqube/vulnhuntr/openqodex/mutahunter（`:52-58`），全是「写完之后查质量」，**没有一个是状态机或总账**；`D:\research-cand\readmes\` 26 份 README 全是代码图/上下文检索类（codegraph、glean、kythe、scip…），与状态栏零重叠。

## §3 结论

**局部替代（明确哪部分）**：`run` 与 `teeth` 两个**输入字段**可以整体由外部填；六栏与四分的**判定与守恒**不可替代。

## §4 替代哪一栏、不替代哪一栏

- **可以由外部填的**：`run`（JUnit/CTRF/Allure 都能逐条给绿红）、`teeth`（覆盖率+变异测试给 killed/survived/no-coverage）。
- **不能替代**：`pendingRecheck`（材料指纹新鲜度，我们独有，见 `02-规格.md:958` §11.2）→ 所以 **A4 待重验外部无对应物**；**A3 未做实验外部无对应物**——它是「`teeth` 字段缺省」这个约定值，外部工具里「没跑过变异」通常显示为 0 或 null，与「跑了但没杀掉」混在一起。
- **四个子数的外部对应物**：

| 子数 | 外部有没有对应物 | 说明 |
|---|---|---|
| A1 算数 | **有**（变异 killed ≈ 有牙的绿） | 但「killed」只说明这次改坏红过，不说明**上游材料没变**；A1 还要求 `pendingRecheck=false` |
| A2 无牙 | **有**（survived / no-coverage） | 但我们的 A2 枚举还含 `hollow-assertion`（判据质量状态，不是变异体状态，`02-规格.md:501`）——外部没有这个词 |
| A3 未做试验 | **无** | 靠「字段缺省」表达，没有任何报告格式把「缺省」当一等状态 |
| A4 待重验 | **无** | 依赖指纹过期传播，外部工具链不共享这个字段 |

## §5 我们凭什么：拆「跑绿」与「值得信」，OSS 做了会不会结构冲突

**不是「没人做」，是「做了会撞」**。Concrete 冲突点三条：

1. **格式层的冲突**：CTRF 把 `flaky` 做成 test 对象上的**布尔可选字段**（[test 对象](https://www.ctrf.io/docs/specification/test)），即「稳定性」是**结论侧**的修饰；我们把它做成**占分母的独立一栏**（INV-16）。若照 CTRF 的结构实现，「不稳定」会退化成 `passed=true` 的附注，六栏相加必然不再等于 N。**规范逼着你违法不变量。**
2. **分母层的冲突**：Quarantine 的整套设计前提是「不稳定请出分母」；我们写死「不稳定必须占分母」（`02-规格.md:338`）。这两个是**同一条规则的两个不相容取值**，不是实现细节差异。
3. **语义层的冲突**：SonarQube gate 的答案空间是 `{pass, fail}` 二元（官方文档原话：「Depending on result, code passes or fails the quality gate」）。我们的「跑绿但不算数」在二元空间里无处安放——它只能被读成 pass。**这正是 `02-规格.md:287` 说的「读者会把 A 当成算数的通过」。**

**所以拆两个数这件事，OSS 里有人做（CTRF flaky、Allure rerun、变异覆盖率都是「另给一个可信度数字」），但没人把它做成「分母守恒 + 顺序判定表 + 一个否决位」的三件套。** 我们真正独占的是**顺序**，不是拆分本身。

## §6 风险：外部填状态栏会不会违反「状态只有一个来源、适配器不产状态」

**会，而且是直接违反。** 证据链：

- `SKILL.md:28` 四条不许之二：「**不许由写方推状态**。状态从材料现算，材料摆在哪、算出哪个就是哪个」；`SKILL.md:19` 自认「做不到状态只有一个来源（INV-01）」——**它连自己的写方都不信，更不会信外部工具**。
- `adr/002`（`设计/adr/002-适配器只产声明不产状态.md:18,31`）：适配器九字段**没有任何字段能表达状态**；换来的是「状态只有一个来源，人机看同一份」。
- **边界在哪**：让 JUnit 填 `run`、让变异工具填 `teeth` **不违反**——这两个是 `run`/`teeth` 的**观测值**，属于「材料」，状态仍由我们的判定表从材料重算（`classification.json` 就是那个唯一谓词，`02-规格.md:251`「不许各写一份谓词」）。**违反的是让 SonarQube 的 gate 结论或 Allure 的 test status 直接落进六栏**——那是把外部的**判定**当**材料**，正是 adr/002 第 24 行说的「变成看板」。
- **一条已有的已知漏洞会放大这个风险**：`adr/002:37` 自己承认 `claims.checkedBy` 只能保证「有一条判据在核」，保证不了「核的是这件事」。外部工具填 `teeth` 时，如果那条变异实验与判据的 `claim` 不对应，A1 就会被虚高——而 A1 是**唯一计入通过数**的子数（`02-规格.md:247`）。

## §7 未实测、别当已验证的

- SonarQube / JUnit / CTRF / OpenMetrics / Allure **五个全部只读文档，零本机安装**【声称】级。`参考/26-横评.md:7` 自己也承认全池 `tested 0`。
- `02-规格.md:257` 声称「把 A1 的 `killed` 改成 `survived` 会报条件不一致 + 重叠 + 遗漏三条」——**本轮没做这个破坏性实验**（只读了 `verify-spec.mjs:80-121` 的判定逻辑，逻辑上成立），属【声称】。
- CTRF `flaky` 与我们的「连续三次不同」是否可对齐：**只读到定义，没做数据对齐实验**。

## §8 一句话

**局部替代可行且只限「填输入」，不可替代判定与守恒。** 六栏、四分、顺序都不该外包；能外包的只有 `run` 与 `teeth` 两个观测字段——而恰恰这两栏（A1/A2）有成熟对应物，难的两栏（A3/A4）没有。
