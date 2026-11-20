# X3 · 契约与 schema 校验：我们是不是「完全没涉及」
> 口径：**声称**＝文档这么写；**实测**＝本轮真跑过，命令与退出码贴行内。
> 路径修正：点名的 `io.mjs`、`verify-spec.mjs`、`check-*.mjs`、`模板-contract.json.md` 在 `V2` 里**全不存在**（V2 只有 `scripts/checks/*.mjs`，`.node-contract/` 空目录），实际住在 **`DSH-ZegelUI V3`**，下文路径相对 V3。
## 0. 先拆词：两个「契约」不是一回事
| | 我们的「契约」 | 别人的「契约」 |
|---|---|---|
| 定义 | **一次可独立验收的工作单元** | **接口约定**（API／数据格式／模块边界） |
| 载体 | `contracts/<id>/contract.json`（`02-规格.md:85-99`） | OpenAPI／JSON Schema／`.d.ts`／Pact |
| 谁写 | Agent 起草、人签（`signedBy`+`frozenHash`，`:148-149`） | 一方写、另一方消费 |
| "校验"指什么 | 这 JSON **合不合字段表** | 双方**实现**符不符合约定 |
| 有没有 | 有骨架、**无 schema** | **完全没有** |
答案：**涉及了 1/3，且涉及的那 1/3 恰好缺 schema**，不是整块空白。`Pact`/`oasdiff`/`openapi-diff` 对的是第二列，跟 §2 A 交集≈0，别拿来填 A。
## 1. 有没有？——A：只到「能解析 + 零散逐条 if」
| 能力 | 有没有 | 证据 |
|---|---|---|
| JSON 解析 | 有 | `skill/io.mjs:44-52` `readJsonStrict` **只做 `JSON.parse`**，三态 `missing/unreadable/parse`；注释无 schema 一词 |
| 字段表 | 有，**散文** | `02-规格.md:85-99`（契约 10 字段）、`:140-156`（判据 14 字段）；`模板-contract.json.md:75-86` **抄第二遍** |
| 机器校验类型/必填 | **没有** | 全 V3 `grep "ajv\|zod\|jsonschema\|json-schema"` → **0 命中**；`grep '"schema"'` → **0 命中** |
| 局部散检查 | 有，**每处各写一份** | `pilot-gate2-audit.mjs:110`（`signedBy` string、`isHex64(frozenHash)`）、`:123-132`（`inputClasses` 数组）；`run-criterion.mjs:71`（`typeof o.expect.exitCode === 'number' ? … : null`） |
| `check-*.mjs` 有 schema 吗 | **没有** | 12 个逐个 grep：唯一 `frozenHash` 命中在 `check-reviewpack.mjs:56,160`，是**找文件里有没有这两个字样**；`check-cards.mjs:153` 的 `need:['assertionId']` 是**判卡片提没提这字段名**，连取值都不看 |
| `verify-spec.mjs` 核什么 | **不是 contract.json** | `:24` 只读 `tools/classification.json`，`:42-59` 核「分类器按行序派生」，与契约合法性无关 |
**实测探针**（本轮真跑）：造四处类型全错的 `contract.json`——`scope:"NOT-AN-ARRAY"`、`provisional:"yes"`、`expect.exitCode:"0"`、`required:"true"`、`inputClasses:"正常"`：
```
node runner/run-criterion.mjs <tmp>/contract.json
→ {"expectExitCode":null,"verdict":"unknown"}  RESULT: 无法判断 1 条（§八 退 3）  EXIT=3
```
**五处类型错一处没报**，被 `:71` 三元静默降级成 `null` → `unknown` → 退 **3**。按 `02-规格.md:668`，`3` 的决策是「补材料」；真实病因是「文件写坏了」＝`:667` 的 **`2`**。**`3` 与 `2` 被合并了**，正面撞 **INV-10**（`:46`）。这是本块最实的缺陷。
## 2. 拆三块
| 子块 | 有没有 | 证据 |
|---|---|---|
| **A 我们 contract.json 的结构校验** | **半个**（解析✓／字段表✓散文／schema✗） | §1 全表；探针退 3 |
| **B 用户项目的 API 契约** | **没有，也不在范围内** | `02-规格.md:60` 七种对象无一种是 API 规格；§八 十二条命令无一条读 OpenAPI。我们验「判据能不能红」，API 规格是**用户输入**不是我们的输出 |
| **C 数据库迁移安全** | **没有，也不该有** | 迁移跑不跑是**判据内容**（`模板-contract.json.md:17`「`command` 只放一条命令」），我们只管退出码 |
B、C 不是漏做，是**刻意界外**（`02-规格.md:648`「十二条，多一条都不许加」）。真缺口只有 A，而修它不需要任何外部工具。
## 3. 每块最值得接/抄的一个
| 子块 | 名字 | 退出码 | 产物 | **不覆盖什么** |
|---|---|---|---|---|
| **A** | **`ajv-cli`**〔池外〕（池内 `26-….jsonl` 60 行 grep `schema` 仅 3 处，**无一处是校验器**：`:4` OpenSpec 反证、`:39` kythe、`:45` Glean） | `0` 全合法／`1` 校验失败／**`2` 参数本身错**（[Exit Codes](https://deepwiki.com/ajv-validator/ajv-cli/11.2-exit-codes)） | stderr 逐条，`--errors=json` 可存证据 | ①**只判结构不判语义**——`id` 是否等于目录名、`frozenHash` 是否真等于内容、`servesSuccessCriterion` 是否真在意图原文里，全不管；②「三件套 claim/observable/scope 相互对得上」表达不了；③不判「未签」 |
| **B** | `oasdiff`〔池内零命中〕 | 破坏 `1`／非破坏 `0`／参数 `2` | Markdown/JSON 变更报告 | 我们**没有 OpenAPI 输入面**，接了没调用点 |
| **C** | 不接 | — | — | 代劳＝替用户判业务对错，与「判据由人签」（`:148`）冲突 |
| **A 备选** | `zod`〔MIT〕 | 无 CLI，**必须 import** | TS 类型＋错误对象 | 比 A **零收益**：已有字段表，要的是「按表校验」不是「用 TS 重写表」——那会造**第三个家** |
**A 拿 `ajv` 当参照不当依赖**（理由见 §4）。另：`spectral` 属 B 线不选；`Atlas`/`Prisma migrate` 属 C 线且要连库；`Pact` 是**消费者驱动双端测试框架**，要两边都能跑，与「单人离线判据」结构性不兼容，**明确不接**。
## 4. 怎么接（重点）：库 vs CLI 的形态冲突
冲突是硬的：`package.json:5`「十二条必跑判据仍是**零依赖**的 node 直跑脚本」，`AGENTS.md`「判据一律 `node scripts/…` 直接跑」；而 `ajv`/`zod` 是**库**，要 `import` → 违反「不 import 上游」。
| 解法 | 判 | 理由 |
|---|---|---|
| ① 只在**开发层**用 | **否** | `package.json:5` 已这么做过（vitest/stryker），但那是「给顾问与变异测试用，十二条**不读这里**」。schema 要跑在每条判据前，进不了 dev-only |
| ② `ajv-cli` 当命令 | **否** | 变第 13 条（违反 `:648`）；退出码 `2`=「参数错」≠我们 `2`=「事故」（`:667`）；一包装就踩 `:391`「包装层会把自己的码替换成判据的码」 |
| ③ 生成静态校验器（`ajv compile -o validate.mjs`，[Standalone](https://ajv.js.org/standalone.html)） | **可用，不首选** | 生成物**无依赖**，是唯一真解开冲突的形态；但生成物要入库评审、**对 schema 特性有限制**（`oneOf`/`$data` 需实测）、每改字段表要重生成 |
| ④ **抄机制，自己写 ~80 行** | **选它** | 要校验的只有 24 个字段（`:85-99`、`:140-156`），只需 6 个关键字：`type`/`required`/`enum`/`items`/`minItems`/`additionalProperties`。80 行够，且能被「改坏必红」验到 |
**落地五步**：①字段表搬进 `schema/contract.schema.json`（**标准 JSON Schema**，不改语法）→ ②`skill/schema-lite.mjs` 只实现那 6 个关键字，零依赖，错误带 JSON Pointer → ③**双向锚死**：另断言「schema 字段名集合 == `02-规格.md` 表格字段名集合」，任一边多/少就红 → ④退出码：结构不合＝**`2`**（修 §1 那个洞）→ ⑤留自检分支，喂坏样本必须红（`AGENTS.md`「任何判据都必须能红」）。若这 80 行再长三倍就切 ③——这条自检分支同时是换方案的决策依据。
## 5. 扩什么边界
**场景**：Agent 把 `"expect": { "exitCode": 0 }` 写成 `"exitCode": "0"`（多一对引号）。
| | 缺 schema（今天） | 加了 §4 之后 |
|---|---|---|
| 静态 | 靠门 2 人眼看（`模板-contract.json.md:90-97` 六条出口判据），双引号肉眼难辨 | `check-schema` **退 2**，报 `/obligations/0/expect/exitCode: expected number, got string` |
| 动态 | `run-criterion.mjs:71` 降级 `null`→`unknown`→退 **3**，被当成「材料不足」 | 在门 1 就停，不进执行 |
抬高的是「写完 contract.json 到门 2 之间」这段**纯人工**，把它换成能红的机器判据，且**退码语义对了**。
**同一洞的两条邻居**（schema 抓不到，但都 80 行能补）：①`frozenHash` **值**是否等于内容重算——`模板-contract.json.md:19-23` 那段固定算法**只有散文没有实现**，比字段类型洞更大；②`id` 是否等于目录名——`模板-contract.json.md:92` 声称是「出口判据 1」，**`run-criterion.mjs` 与 `pilot-gate2-audit.mjs` 都没有这一句**，声称有、实测无。
## 6. 风险
| 风险 | 说明 | 处置 |
|---|---|---|
| 库 vs CLI 形态 | `ajv`/`zod` 必须 import，撞零依赖（`package.json:5`）；`ajv-cli` 要包装层，踩 `:391` | §4 ④；③ 当升级路径 |
| 退出码语义错配 | `ajv-cli` 的 `2`＝「执行前参数错」，我们的 `2`＝「确定事故」（`:667`）——数字同、含义反 | 不包装 CLI |
| 许可 | `ajv` **MIT**（[license](https://ajv.js.org/license.html)）、`zod`/`Pact` MIT、`spectral`/`oasdiff` Apache-2.0——**都过线，许可不是拦路项**，拦路的是形态 | 走 ③ 则生成物是 MIT 派生物，保留版权声明 |
| **两个家** | 字段表现有 3 份（`02-规格.md`、`模板-contract.json.md:75-86`、`check-cards.mjs:153`），加 `schema.json` 是第 4 份 | 「双向锚死」是**接之前的前置条件**，否则接完只多一处会分叉的地方 |
| 过度校验 | `additionalProperties:false`+全量 `required` 会误杀 `dependsOn`/`overlapsWith`/`teeth`/`breakPatch`/`timeoutSec`/`spansContracts`（`:95-98`、`:151-155`） | 严格按 `:87-99`「必填」列映射，不自己发明松紧 |
| 未实测 | `ajv-cli` 退出码来自文档非本机；`ajv compile` 对 `oneOf` 的限制、`oasdiff`/`spectral`/`Pact` 均**未安装未跑** | 按 `AGENTS.md` 记为**声称**，不写成已验证 |
## 7. 结论
| 选项 | 判 | 一句话理由 |
|---|---|---|
| 装 `ajv` 当依赖 | **不接** | 库形态撞零依赖；只要 6 个关键字，为它还引一整个引擎不划算 |
| `ajv-cli` 当第 13 条命令 | **不接** | 违反 `:648`；`2` 语义对不上 |
| **抄机制**（`schema.json` 单一事实源＋80 行＋双向锚死） | **接，P1** | 直接修掉 §1「坏类型→退 3」这个**撞 INV-10** 的真缺陷；零依赖、可红、可验 |
| B（API 契约）/ C（迁移安全） | **不接** | 不是缺口是界外（`:648`）；接了也没调用点 |
**排序理由**：A 同时解决三件事——①`3`/`2` 语义合并（INV-10）；②字段表三处重复有了机器锚；③「门 2 靠人眼」换成能红的判据。B、C 做完**没有一条判据会因此变红**。
**必须同时声明的边界**：schema 只保证「文件长成字段表的样子」，不保证「契约是个好契约」。后者仍是门 2 九条条件（§15.1）与人签的事——**别把接了 schema 当成门 2 变轻了。**
---
**收尾**　① 写到 `D:\_plans\cap\X3-契约与schema.md`　② 不是空白：A 有「解析＋散文字段表＋零散 if」，**缺机器 schema**；B/C 是**刻意界外**，不是漏做　③ 最值得抄的是 **`ajv` 的机制**（`schema.json` 单一事实源＋80 行零依赖校验器），**不装 `ajv` 本身**；同时修掉「坏类型退 3」→ 应退 2
