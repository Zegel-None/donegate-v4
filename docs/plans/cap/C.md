# 能力块 C · 证据三件套 + 哈希链 + 材料指纹 + 过期传播（待重验）

> 基线 `DSH-ZegelUI V3\`。**【实测】**=本机读到代码/文件；**【声称】**=只到规范/README 正文。
> 结论：**局部替代**——签名与信封层可换 in-toto+cosign 且更强；**「上游材料变了→自动待重验」无等价物**；而我们已实现的部分远多于未实现的部分。

## 1 我们这块做了什么

**三件套**（`设计/02-规格.md:168-178`）：`start.json`（契约/判据/命令原文/材料指纹/开始时间/运行器版本）、`report.json`（退出码/输出摘要/实测值/耗时/是否超时）、`end.json`（成功失败/互哈希）。缺一份即不算有效运行。另加两个 **§2.6 原文没有**的必含项：`run.head`（**运行时那个提交，不是当前 HEAD**）、`run.criteriaHash`，理由是 §8.2.2 ②③ 缺它就没有输入（`模板-证据记录.md:36`）；同处自我澄清「`claim/observable/scope` 是判据字段，不是本文件必含项」。

**哈希链**：`report` 含 `start` 哈希、`end` 含 `report` 哈希，断一环判「无法判断」（`02-规格.md:178`）。口径＝**整文件原始字节 SHA-256 小写 hex，不格式化不换行**（`模板-证据记录.md:32`；G-09 定死於 `skill/10-…（技能版）.md:196`——但 `:7-9` 明写本文只是技能版解释、不许拿来反驳设计包）。实现 `skill/pilot-score.mjs:183-193` **按值不按字段名**比（`:165-167` 记着：早先按 `hashStart/prevHash` 白名单判，把「链对、只是名字不同」误判成断）。哈希只有一处实现 `skill/hash.mjs:12`，此前 11 份脚本 4 类变体（`hash.mjs:1-8`）。**另有完全不同的一条链**：§八 事件链 `prevHash=H(前一条全部字段)`，用来排 freeze→implement→signoff 先后（`02-规格.md:704-733`），别与三件套混淆。

**材料指纹**：卡片形态是逐材料列表 `materials:[{path,sha256}]`（`模板-证据记录.md:14,21`），§2.6 只写「材料指纹」四字（`:174`）；夹具退化成单值 `materialFingerprint:'sha256:'+sha256('fixture-materials-v1')`（`check-reviewpack.mjs:165`）。**【实测】全仓（除 node_modules/_备份）grep `materialFingerprint` 只命中夹具与总账计数解析，无一处把「材料当前哈希」与「证据记的指纹」比对**；`.node-contract/evidence/` 只有 `sum-two`，`V3\证据\` 只有 `审查记录/`——三件套与指纹目前是规范+卡片+夹具，不是跑通的产物线。

**「待重验」由谁触发**：规格的依赖传播表，不是代码（`02-规格.md:936-943`）：自己代码/直接依赖/底座→**过期**；自己判据→**无法判断**（`frozenHash` 不符）；**传递依赖→仍「通过」但标 `pending-recheck`**；两者**都不计入通过数**。区别：过期＝材料确定变了旧结论作废；待重验＝不确定是否受影响（`:945-952`）。清标记只有一条理由「能证明下游消费的全部相关输入或产物保持一致」；**「重跑仍通过」「`conclusionHash` 未变」「有牙」三条都不许清**（`:958-973`，重申于 `门4-证据.md:22`）。这是对 early cutoff 的**撤回**：反例 价格A→合计B→格式化C→结账D，A 在 1000 元少收 100，B/C 结论/输出/退出码全不变，D 会红；根因「**测试结论相同不能证明下游消费到的行为或数据相同**」（`:906-932`）。`conclusionHash` 降级为只看变化与去重（`:979-986`）。

**`check-reviewpack` 守哪几行**：`:66-68` 只判 start/report/end **文件存在，不重算**；`:79-108` 清单闭合对 MANIFEST 做**三向零**——清单外文件(`:92`)、幽灵条目(`:93`)、**哈希对不上**(`:95-99`，用已读进内存的那份算)——但对象是复核包文件，**不是那两段链**；真正重算链的是 `pilot-score.mjs:189-193`。读失败置 `null` 不折成 `''`（`:44-47`，`''` 是合法空文件，折平等于伪造转绿）。七份夹具各只许红一行，`tamper`=加一字、`ghost`=塞幽灵条目（`:230-237`、`:241-249`）——**这条判据有牙**。口径锚点九个字符串写死（`:278-289`），卡被改就红。诚实边界在文件头 `:15-19`。

## 2 谁做同一件事

**先说明：60 条候选池零覆盖 C 块【实测】**。`参考/26-….jsonl` 60 行按 id 逐条看无一是证据/供应链完整性工具；对 `what`+`fit` 正则检索 `证|provenance|attest|SLSA|哈希|hash|签名|sign|指纹|篡改|tamper|in-toto|sbom|rekor` 命中 12 行（OpenSpec、MetaGPT、aider、wshobson/agents、qodo-cover、spec-workflow-mcp、openreview、openqodex、codegate、codexqa、agent-security-scanner-mcp、srclight），**全是把词当普通词用**。最接近两条也都不在 C：`openqodex`＝证据带可校验引用行的**审查门**（对我们门 5）；`srclight` 的 `index_freshness`＝**索引**新鲜度（形态像「过期」标，schema 级非证据级）。该文件自述「readme 54、source 6、tested 0」，第六节共性盲区无一条涉证据完整性。`D:\research-cand\readmes\` 25 份是代码索引池（aider/repomix/scip/glean/kythe/joern/codeql…），同样零覆盖。

| 池外【声称】 | 做了什么（规范正文） | 对我们哪条规则 | 覆盖 |
|---|---|---|---|
| **in-toto Attestation** | Statement：`subject[].digest` 绑材料、`predicateType` 声明语义、`predicate` 放载荷；validation 伪代码=信封验签→声明层→匹配 subject | **材料指纹**（`{path,sha256}` 就是它的 ResourceDescriptor digest）、`run.head`/`criteriaHash` 这类绑版本字段 | 格式层完全覆盖 |
| **SLSA v1.2 build provenance** | `buildDefinition{buildType,externalParameters,resolvedDependencies}`+`runDetails{builder.id,metadata{startedOn,finishedOn},byproducts}`；`resolvedDependencies`＝v0.2 `materials` 改名；**completeness「best effort」** | start 的命令原文+材料+时间+runnerVersion、report 的耗时/超时/实测值 | 一张表全覆盖 |
| **DSSE** | `{payload,payloadType,signatures}`，签的是 `PAE(type,body)`，**不做 canonicalization**；支持 (t,n) 多签 | **同一位置、同一目的**：证明内容没被换过＝我们的互哈希 | 替代哈希链且更强 |
| **sigstore/cosign** | `sign-blob --bundle`/`verify-blob`；keyless 要求 `--certificate-identity`+`--certificate-oidc-issuer`，默认登 Rekor；新 bundle 支持离线验证 | 我们**明确不做**的那层（`模板-证据记录.md:54`「只做 SHA-256 互哈希，不签名、不核身份」） | 只有它能补「三份一起改」 |
| **Tekton Chains** | 观察 TaskRun/PipelineRun 完成→快照→**format→sign→upload**；输入靠 `CHAINS-GIT_URL/COMMIT` 或 `*ARTIFACT_INPUTS{uri,digest}`，**digest 必须精确 commit 不能是 tag/分支** | 运行前写 start、跑完写 report、收尾写 end 的**时序**；精确位对应 `run.head` 不许用当前 HEAD 顶（`02-规格.md:770-777,783`） | 形态可抄，绑死 K8s **底座不可搬** |

## 3 结论四选一

**【局部替代】**。可换：字段形状→SLSA provenance 谓词；互哈希→DSSE+ECDSA；验签失败语义→cosign 非零退出再映射我们的四值；时序自动化→Chains 形态。必须自建：**过期传播/待重验**（`02-规格.md:934-986`）与 **`run.head`≠当前 HEAD** 这条事实区分（`:770-777`，SLSA 把 git commit 当材料，不区分「当时跑的」和「现在在的」）。
不换签名层的正当理由不是偷懒：两代价表算过两边**剩余漏检同为 1 类**——cosign 剩「本人重签」，我们剩「三份一起改」（`模板-证据记录.md:60-65`），我们少付 2 签 2 验加托管。**前提是单人项目**；一旦有第二人能改证据，cosign 的 1 类立刻变成优势。

## 4 先判方向

**主生产者、兼消费者**：产出三件套交判方（`verify pack`，`02-规格.md:685`）为主路径；验别人产物（`verify apply`、`freeze --signoff`，`:686,:694`）只在门 5 发生。
**输入**＝判据三件套+`command`+材料路径表+`run.head`+`run.criteriaHash`；**输出**＝`.node-contract/evidence/<契约>/<判据>/<时间戳>/`，同一目录只放一次运行、重跑另开、别处不留副本（`模板-证据记录.md:9,13`）；消费者输出＝`verify-result` 记录与 `signoff.packageHash`（`02-规格.md:717,726`）。
**失败语义（不许 0）**：**验签失败→2**（不是「没过」是「有人动过」）；**材料不全/跑不起来→3**（`verify pack` 证据不全得 3，`:685`）。接 cosign 时**先分类再映射**：`verify-blob` 退 0→再走我们的链，全过才 0；退非 0 且 bundle/证书**在但验不过**→**2**；退非 0 且 **bundle 或 trust root 缺**/二进制不在 PATH→**3**。禁 `|| true`、`continue-on-error`、只用 warn（仓库 AGENTS.md）。
**不改人家代码怎么保证**：①只当进程调不 import，`spawnSync` + **子进程直读退出码**（`runner/run-criterion.mjs:60-65`，`:9`「不采信模型自述退出码」）；②上游口径写成判据里的**锚点字符串**，改名即红（仿 `check-reviewpack.mjs:285`）；③**适配器只许产出产物与声明，不许产出状态**，否则整套退化成看板（`设计/04-RFC.md:214`）——cosign 只贡献「验过没验过」一个声明，证据状态仍由我们从材料重算。

## 5 凭什么不能全换

池外五个**都没有**「材料变了→旧证据怎么办」：in-toto 只有 link metadata 的 `materials` 摘要，规范把处置甩给 consumer 的 policy engine；SLSA 明写 `resolvedDependencies` **completeness is best effort**、递归检查 **OPTIONAL 且无要求**，对过期只有一句「trimming heuristic…almost always necessary」让你自己想办法；cosign/Rekor 解决的是「签名之后有没有被改」（时间点之后），不是「合法变更发生后下游要不要重验」；Chains 连这个概念都没有。
更进一步，**照搬 SLSA 的依赖模型也不行**：它的「best effort」和我们 §11.2「证明**全部**相关输入未变」直接冲突；供应链工具全套建立在**数据依赖**上，而 `02-规格.md:924-930` 已论证「产物字节相同⇒下游看到相同」在构建系统成立、在验收系统不成立——**构建产物是数据，业务节点消费的是行为**，这正是我们撤回过一次的错误。设计包自己也认了：最严重那处不是「不知道有现成做法」，是**用一个正确的顾虑说服自己接受次优方案**（`04-RFC.md:184`），借用表从 in-toto 只借了材料哈希、**没借传播**（`:241`）。

## 6 风险

**6.1 最大风险不是签名，是没有比对器【实测】**：三件套+互哈希有实现（`pilot-score.mjs:183-193`）也有能红的判据（`check-reviewpack.mjs:79-108`），但**材料指纹没被比对**、**`pending-recheck` 只作总账一格被解析**（`pilot-score.mjs:87,206`），**没有任何代码从依赖图推「谁该被标待重验」**。形态是格式与判据在、传播引擎不在。
**处置（已在给定处置里选定，不再停等）**：**接 in-toto 谓词格式 → 自建比对器（材料差集→六档传播→待重验）→ 暂不引 cosign 签名**。理由：签名是第二道防线可后加，格式越早标准化越省迁移（G-09 `:207` 已警告换归一化会让历史哈希全部重算）；且在出现第二个能写证据的人之前，签名买不到安全增量。

**6.2 零依赖验签的边界**：现在是**零依赖零密钥离线**（`模板-证据记录.md:63`）。挡得住单段被改/被换/缺一份/清单漏项幽灵条目（`check-reviewpack.mjs:92-99` 三向都红）；挡不住**三份一起重写+两条链重算**（同处「1 类：三份一起改」）。引 cosign **边界只会移动不会消除**：持私钥或持身份的人仍可重签，`门4-证据.md:40` 原话「挡的是『手改』不是『造假』」（解法册 I4 同义）。多付「每份证据 1 步密钥操作 + 1 步签发方校验」（`门4-证据.md:40`）。

**6.3 本地密钥 vs keyless+Rekor／密钥怎么管**：本地密钥无网络依赖，但**私钥不许进 CI 变量**、托管（备份/丢失/轮换）落到一个人头上；keyless 无长期私钥，但验签要 Sigstore 公共设施与 OIDC 身份——**我们不在 CI 里跑，没有 OIDC 身份可取**；**离线**：新 bundle 格式支持离线验证，老的 `.sig`+`.crt` 分离格式要连 Rekor。若一定要引，**选「本地密钥+新 bundle+`--offline`」，避开 keyless**。但**密钥归属无解**：单人项目里「持私钥的人」和「能改证据的人」是同一个人，签名只多一道自己给自己发的证——这正是当初不引它的正当前提（`模板-证据记录.md:62`）。

**6.4 其余**：①`materialFingerprint` 两套读法并存（卡片列表 vs 夹具单值），与 G-09 修前「11 脚本 4 类变体」同类，**接 in-toto 前必须先把归一化定死成一处置实现**；②上游改名风险实存——SLSA v1.0 已把 `materials` 改名 `resolvedDependencies`，若按字段名解析会重演 `pilot-score.mjs:165-167` 的误判，**按值/语义判不按字段名判**；③`check-reviewpack.mjs:268-272` 注释说「记无法判断」而代码 `exit(1)`，按 §八 应为 **3**——单独修，别顺手改。

---

**收尾** ①写到 `D:\_plans\cap\C.md` ②**局部替代**（签名/信封/字段格式可换且更强；过期传播与待重验不可换）③池外补了 in-toto Attestation Framework、SLSA v1.2 build provenance、sigstore/cosign、DSSE、Tekton Chains（五个全【声称】，读到规范正文，未装未跑；Chains 判「形态可抄、底座不可搬」）。
