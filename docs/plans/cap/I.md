# 能力块 I · 功能树/流程图 + 孤儿两向计数（INV-17/18）+ `source` 必须是人的原话 —— 与开源项目池对照

**评审员**：cap-i2-tree（只读，只写本文件；未建评分卡）　**日期**：2026-11-20
**路径口径**：仓库根 = `D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V3`（下称 `V3/`）。V2 里没有这些文件，同 H.md。
**证据分档**：我方一律 `文件:行`；【实测】是我这轮真跑过的命令与退出码；【声称】是文档/README 自述；【推断】是我按机制推的，未跑。
**本轮实测**：`node skill/check-orphans.mjs` → PASS，exit 0（口径 2 张卡 7 个锚点全在 + 6 份夹具判读全对）；`node skill/check-arch-graph.mjs --no-probe` → PASS，exit 0（17 节点 14 solid / 2 hole / 1 fog，指纹 14/14）。

---

## 1. 我们做了什么

**① 孤儿两向怎么算**（`V3/skill/check-orphans.mjs`）——不是一张图，是**两份目录的文件对撞**：

| 向 | 算法（行号） | 排除项 | 判红方式 |
|---|---|---|---|
| 孤儿契约 | `referenced = union(functions[].contracts)`；`contracts` 里 `!referenced.has(id)`（`:49-50`） | **`retired` 非空的契约整份不进计数**（`:36`、`:50`），理由「退役不计入任何计数」`设计/02-规格.md:97` | 点名「未登记功能：gudan」（`:52`） |
| 孤儿功能 | `!f.contracts \|\| length===0 \|\| some(c => !known.has(c))`（`:55-56`）——**悬空引用也算孤儿**，不只看空数组 | 无 | 点名「声明了没做」（`:58`） |

注意两向**不是对称的**：契约向只查「有没有人引用」，功能向还查「引用的是不是真契约」。§3.3.1 表里写的功能向是「为空，或**全部**指向不存在的契约」`设计/02-规格.md:218`，代码放宽成 `some`（任一悬空即红）——**口径比规格严，这是有意还是无意没写**，属待裁点。

**② 功能层两个计数是什么**（`设计/02-规格.md:212-229`）：**孤儿功能**（声明了要做但没契约实现）与**孤儿契约**（有契约但没功能挂）。规格自称「孤儿契约是这三个数里最重要的一个」，抓的是「你干了活，但没人记得这算个功能」（`:221`）。两个数**都要进总账**、与六栏并列不混淆，例：`功能 12 项：有实现 9、孤儿功能 2、孤儿契约 1`（`:225-229`）。
**硬约束是「不许自动归」**：机器能发现「这个契约没挂功能」，但不能替你决定它该挂哪个（`:223`）；卡片步骤 3 同口径「孤儿契约逐条列清单、标未登记功能，不许自动归到任何功能上」（`node-contract/references/状态与功能树.md:15`）。

**③ `source` 空值为什么即红**（INV-18，`设计/02-规格.md:54`）：

- 规则面：每个功能与每条 `after` 连线都要有 `source`（人的原话），**空值即红**，不许用「基于分析」「根据规范」「从代码推断」顶替（`:54`、`:111`）。
- 存在理由一句话：`source` 是「人说→Agent 画→机器渲染→人看图」这一回合**不腐烂的关键**，每个框和每条连线都必须追到人的一句原话（`17.1.1`，`:1445`）。写不出原话 → 这个框不许进图；Agent 凭代码看出来该有个功能 → **判红**，因为「代码里看得出的是有契约，不是这是个功能——功能是业务判断，代码里没有」（`17.1.2`，`:1466-1474`）。
- 代码面：`source.trim()===''` **或**命中 `/基于分析|根据规范|从代码推断|总结|概括/` 即红（`check-orphans.mjs:66-68`）；渲染侧要求 `status --flow` 拒绝渲染并报红（`模板-functions.json.md:48`、`状态与功能树.md:34`）。
- **关键限度，我们自己写了**：「机器能查 = `source` 非空 / 不含三个禁用短语 / 转引的决策记录存在；**机器不能查** = 这句话是不是真从人嘴里说出来过 / 是否被断章取义」——所以最后一道检查只能靠人（`:1476-1484`）。`source` 即红挡的是「静默的伪造」，挡不住「有一句原话但用错地方」。
- 【实测 caveat】`SUMMARY` 行说「四行全过（孤儿 0/0）」（`:105`）——**这是硬编码字符串，不是计数**；6 份夹具 + `--root` 真实项目都不打印真实孤儿数。

---

## 2. 谁在做同一件事（逐个点名 → 对应我们哪条）

| 候选 | 它做的是哪一向 | 对应我们的 | 它做到哪一步（证据） |
|---|---|---|---|
| **dependency-cruiser**（池内已用；本仓库装了 depcruise 且用其七条规则） | **只有一向**：孤儿模块 | 我们的「孤儿契约」的**粗粒度版** | 内置规则 `no-orphans`：`from:{orphan:true, pathNot: <dotfile/d.ts/tsconfig/babel/webpack>}`，`severity:"warn"`；注释原话「orphan module - it's likely not used (anymore?)」[no-orphans.cjs](https://unpkg.com/dependency-cruiser@18.2.0/configs/rules/no-orphans.cjs)【池外取源，实测版本 18.2.0】。判据「没人 import 这个文件」，**不是**「没被任何业务功能登记」 |
| **knip** | 只有一向：unused dependencies / exports / files | 同上粗粒度版，仅 JS/TS | README 首段「finds and fixes **unused dependencies, exports and files**」`D:\research-cand\readmes\webpro-nl__knip.txt:16`；横评 verdict「可选」，语言面窄 `26-…横评.jsonl` knip 条 |
| **madge** | 环检测 + 人看的依赖图 | 无对应（我们不判环） | 「generating a visual graph…, finding circular dependencies」`pahen__madge.txt:15`；横评判「不适用（面向人非 agent）」`26-…横评.md:40` |
| **codegraph / codebase-memory-mcp / kythe / Glean** | 符号级调用图与上下文，**不做孤儿判定** | 无对应 | codegraph README 全文 4 段无 orphan/unused/dead 字（grep 无命中）；kythe「定义/引用解析，需接构建系统」、Glean「大规模事实库」`26-…横评.jsonl` 对应条 |
| **Structurizr / C4** | 模型一致性（父子层级、关系端点） | 我们的**「结构完整性」**，不是业务挂接 | 渲染前校验：container 无 softwareSystem 父、component 无 container、关系端点不在 workspace、关系连父子 → 报错（[limitations.md](https://github.com/sidorov-as/c4-diagrams/blob/68e2934830e3af7372709b5a08d3f9639deefee2/docs/renderers/structurizr/limitations.md)）。相对的工具 `drawio-structurizr` 明写 `C4-ELEM-003 / warning / Has at least one relationship`（[pypi](https://pypi.org/project/drawio-structurizr/0.2.0/)）——**这是「晕元素无关系」，不是「功能无契约」** |
| **arc-grower 的图**（本机 `.arch/graph.json`） | 节点状态 + 绑定 + 指纹 + 探针 | 我们的**图本身**与「状态由退出码现算」 | `check-arch-graph.mjs:9-13`：solid 必须绑真实文件、记 sha256、且挂一条退出码 0 的探针；`hole/fog` 不许绑。**没有「契约↔功能」这个维度**：节点状态只有 solid/hole/fog 三值（`:49`），边只查 `contract` 非空或非 TBD（`:71-74`）【实测 17 节点 16 边全过】 |
| **Doorstop**【池外】 | **两向都有**，但在「需求文档树」上 | 最接近 INV-17 的双向 | 校验器同时报两向：`WARNING: 有子文档的 item 没有任何子 item 链过来`（＝我们的孤儿契约）与 `WARNING: 子文档里 normative 非 derived 的 item 没有链接`（＝我们的孤儿功能），另有 `--strict-child-check` 专列「no links from document: TUT」（[doorstop validation](https://doorstop.readthedocs.io/en/v1.6/cli/validation/)）。**另有一个我们没有的东西**：link 带父 item 的 `fingerprint`，父文一变即报 `suspect link`【这是对我们「source 不腐烂」的直接挑战】 |
| **OpenFastTrace**【池外】 | **两向都有**，且带 `Orphaned` 链接状态 | 术语几乎一一对应 | 用户手册：`feat → req → dsn → impl`，每个 item 声明 `Needs: dsn, uman`，**没被覆盖就是 `not ok`**；出链状态表里**明确有 `/ = Orphaned`**；模块类型可自定义（`feat/req/arch/dsn/impl/utest`）；退出码 0/1/2（[user_guide.md](https://raw.githubusercontent.com/itsallcode/openfasttrace/9b3ff4356d8086cdd3dc1824dc3dc268e2860fc1/doc/user_guide.md)）。**关键差异：它的覆盖靠源码里的 tag 注**（Tag Importer 支持 .js/.py/.java 等），即「代码里显式标注挂哪个需求」 |
| **arc42**【池外】 | **没有机器** | 模板，不是判据 | 「Building block view … is **mandatory**」，黑盒/白盒层级要求（[section-5](https://docs.arc42.org/section-5/)）；一致性检查靠第三方 Sphinx-Needs 等做 traceability glue（[x-as-code](https://github.com/useblocks/x-as-code/blob/544706282a708d1f22877b123f370bee27560f47/docs/how-to-guides/arc42/index.rst)） |

---

## 3. 结论（四选一）

**选「保守自研 + 借机制」——不是「能局部替代」，也不是「不可替代」。**

理由三条，都不靠形容词：
1. **两向约束在 OSS 里存在，但都长在「需求文档树」上，不在「代码契约上」**：Doorstop / OpenFastTrace 是真双向（见上表），dependency-cruiser / knip 只有一向。所以「双向」不是我们的发明；我们的发明是**把双向约束在处理层、不靠源码注解**（OF T 的 `impl~` tag 必须写进源码，Doorstop 的 link 必须手建）。**这两个前提我们都不要**：代码不许为文档加 tag，link 不许人手工维护。
2. **外接会引入我们明确禁掉的工作量**：OF T 要求给每条 impl 打 `impl~xxx~1` tag 才有覆盖（user_guide 的 Tag Importer 节）；Doorstop 要求 `doorstop link LLR001 REQ001` 逐条手建（[quickstart](https://github.com/doorstop-dev/doorstop/blob/f34c3c2a198f7e54f778787edc64b8a95b5fada5/docs/getting-started/quickstart.md)）。按 §17.1.1「人不碰 JSON、不画箭头」与「结构化数据全部由 Agent 产出」（`设计/02-规格.md:124,1443`），**这两条都是把人重新拽回手工维护**。
3. **它们都缺我们的第二条件**：`source` 是人的原话（INV-18）。OSS 里最接近的是 Doorstop 的 `fingerprint`（父文变了链接变 suspect）与 OFT 的 `revision`（版本号一跳废掉全部覆盖）——都是**「文档变了自己知道过期」，不是「这句话是编的」**。这 43 行代码里没有任何工具能替。

---

## 4. 若能局部替代

**a) 「孤儿计数」能否被 dependency-cruiser / knip 替？——能替「粗粒度那一向」，且替了以后会丢两件东西。**

- 能替的：`no-orphans` 抓「仓库里没人 import 的模块」≈ 我们的**某个子集**：一个契约的实现文件，如果谁都没引，那这个契约大概率也没被任何功能挂上。**这是代理指标，不是同一判据**。
- 替了会丢：①**退役例外**（`retired` 非空的契约不进计数，`check-orphans.mjs:50`；dependency-cruiser 不认识业务元数据）；②**另一向**（「声明了没做」体现在 `functions/*.json` 的 `contracts:[]`，代码里根本没有对应文件，**依赖图里看不见**）；③默认 `severity:"warn"`——按我们「禁止只用 warn 让门禁失效」的常驻条款（`AGENTS.md`），直接拿默认配置进来就是一条假判据。
- 更重要的是**工具自己的口径是「删除」，我们的口径是「登记」**。`no-orphans` 注释第二句是「Either use it or remove it」（同上链接）——它建议你把孤儿**删掉**；我们要的是**把它挂到某个功能上**，而且不许自动归（`:223`）。同一个观测，处置相反。
- knip 更远：只覆盖 JS/TS 的 dependency/export/file，且本仓库的契约与功能是 JSON 数据，不在它的扫描对象里。
- **做法（推荐）**：不引 knip；dependency-cruiser 已在用，**保持它只做边界**（`模板-contract.json.md:103` 已经这么定了：「本卡不建依赖图：`scope` 只作声明」），把 `no-orphans` 当**交叉校验的一条提示**，不作为孤儿判据的替身。

**b) 「功能与契约的挂接」有无 OSS 等价物？——有，两类，都不直接可用。**

| OSS 形态 | 等价程度 | 卡在哪 |
|---|---|---|
| 需求追溯（Doorstop / OpenFastTrace） | 语义最近：双向覆盖 + 未覆盖即红 + 有术语表 | 覆盖面靠**人建 link / 源码打 tag**；数据模型是「文档树」，我们没有文档树，只有 `contracts/` 与 `functions/` 两份 JSON |
| 架构模型（Structurizr / C4 / arc42） | 只等价「结构完整性」 | 没有「功能→契约」这层语义；C4 的最近概念是「元素有没有关系」 |
| 议题追踪（Jira/GitHub issue ↔ commit，未在池内） | 概念同构（工作项 ↔ 实现） | 需外部服务、非离线、不可跑成判据 |

**没有一个 OSS 同时具备：①双向必需；②`source` 必须是原话；③退役例外；④不许自动归。** 这四条的组合是我们自己的。

---

## 5. 我们凭什么

**「每个功能必须挂至少一个契约、每个契约必须挂至少一个功能，任一为空即进缺口清单」这条双向约束——OSS 有，但要看清「有」到什么程度：**

| 维度 | dependency-cruiser / knip / madge | Structurizr / C4（+ 校验型周边） | Doorstop | OpenFastTrace | **我们** |
|---|---|---|---|---|---|
| 「未使用」（声明了没挂） | ✅ 未用模块/导出（`no-orphans`、knip） | ⚠️ 仅「元素无关系」类 warning | ✅ 子 item 无链接 | ✅ `+` 未需要覆盖 / `/` Orphaned | ✅ 孤儿契约 |
| **「声明了没做」（挂不上的那一向）** | ❌ **全都没有** | ❌ | ✅ 父 item 无子链接 | ✅ `-impl` 未覆盖 | ✅ 孤儿功能 |
| 双向同时为门禁失败 | ❌ | ❌ | ⚠️ 默认 WARNING 级 | ✅ `not ok` / 退出码非 0 | ✅ 四行布尔 + 清单 |
| 退役/失效例外 | 靠 `pathNot` 例外清单手写 | tags 过滤 | `inactive` item | `revision` 跳号即失效 | ✅ `retired` 非空整份排除 |
| 来源可追到「人的原话」 | ❌ | ❌ | ⚠️ fingerprint（只判「父文变过」） | ⚠️ revision（只判「语义变过」） | ✅ `source` 逐字 + 三个禁用短语判红 |
| 发现后**不许自动归** | ❌（建议删掉） | ❌ | ⚠️ 由人显式 link（天然不自动） | ❌（靠 tag 自声明） | ✅ 明文 `:223` |

**一句话**：**「未使用」这一向 OSS 到处都是；「声明了没做 + 不许机器替它归位 + 来源必须是人的原话」这三件叠在一起的，池内池外都没有。** Doorstop 与 OFT 是唯一两个两向都有的，代价是每条挂接都要人写一遍。

---

## 6. 风险：会不会变成第三套图

**已经存在两套，本机实测口径不同（这不是推断）：**

| 套 | 文件 | 节点语义 | 节点状态 | 边语义 | 机器检查 |
|---|---|---|---|---|---|
| 架构图 | `.arch/graph.json`（17 节点 / 16 边，14 solid + 2 hole + 1 fog） | 架构能力块（`entry_input`/`core_transform`/…） | `solid/hole/fog`，由**退出码现算** | `contract` 文本非空、非 TBD | `check-arch-graph.mjs`（绑定 + sha256 指纹 + 探针） |
| 功能树/流程图 | `functions/*.json` + `contracts/*/contract.json`（**本仓库目前 0 契约、0 功能**） | 业务功能框 | 五符号 `⬤◐○✗∅`，由判据结果算 | `after`（人说）+ `contracts`（纵向） | `check-orphans.mjs` |

**两套之间目前没有任何交叉引用**——`.arch/graph.json` 里 `views` 节点只是把自己的 `file_path` 指到 `skill/check-orphans.mjs`，节点本身不来自 `functions/`。

**接外部工具的三种走法，风险各不相同（有疑问一律按「不新增第三套」处置）：**

1. **把 dependency-cruiser / knip 接成孤儿判据的上游** —— **批准为「提示源」，不批准为判据。** 理由：判据一旦由外部工具出，就要把它的 `warn` 抬成 error、要写 `pathNot` 例外清单（＝我要维护一份 `retired` 的影分身），而它给的观测（没人 import）与我们要求的处置（挂到功能上、不许自动归）方向相反。危险不是多一套图，是**多一份口径**：同一个「没人用」，两个工具各说各话，人不知道该信哪条。
2. **用 Structurizr 做架构图、我们的功能树做业务图** —— **会变成第三套，建议不接。** 因为 `.arch/graph.json` 已经是事实上的架构图，再接一个 C4 模型就是两份架构事实（`AGENTS.md`「一个事实一个家」）。**若一定要图形化，走「导出」不走「同步」**：从 `.arch/graph.json` 单向生成 C4 DSL/静态 SVG，不回流、不在 Structurizr 侧改结构。
3. **让 Doorstop/OFT 承担两向挂接** —— **不接。** 它会和 `functions[].contracts` 抢「功能必须挂契约」这个事实的家，同时把「人不碰 JSON」变成「人天天 `doorstop link`」，正好踩反 §17.1.1 的第一步。

**唯一值得抄的机制（抄机制不抄工具）**：Doorstop 的 `fingerprint` 与 OFT 的 `revision` —— 我们 `source` 明确写着「人改过主意 → 换成最后那句原话，旧的原话不删，进 `decisions/`」(`设计/02-规格.md:1450`)，但**「换过之后旧的挂接还成立吗」目前没人判**。这是 INV-18 唯一的真空档，可补在 `check-orphans.mjs` 第 ④ 行旁边（判 `source` 引用的决策记录是否存在），而**不必引入任何外部工具**。

**两条当场可用的待裁点**（我选一个处置，不停等）：
- **代码比规格严**（`:56` 用 `some`，`:218` 写「全部」）：**建议以代码为准，把 §3.3.1 表里「全部指向不存在的契约」改成「有一项指向不存在的契约」**——悬空引用本身就是坏数据，不该拖到「全部坏了」才红。
- **`（孤儿 0/0）` 是硬编码**（`check-orphans.mjs:105`）：**建议改成打印实算的两向计数**，否则这一行永远绿，违反「任何判据都必须能红」。

---

## 收尾

① 写到 `D:\_plans\cap\I.md`（只写这一个文件，未建评分卡）。
② 结论：**保守自研 + 借机制**（第 3 节四选一中的第三类）——双向约束在 OSS 存在（Doorstop / OpenFastTrace），但挂在需求文档树上、靠人建 link 或源码打 tag；dependency-cruiser / knip 只有「未使用」一向且默认 warn；`source` 必须是人的原话没有任何工具替。
③ 池外补了 **Structurizr/C4、Dependency-Cruiser（`no-orphans` 规则源）、Doorstop、OpenFastTrace、arc42**；池内复核 codegraph / codebase-memory-mcp / kythe / Glean / madge / knip 六条（codegraph 与 kythe/Glean README 里无 orphan/unused 字）。
