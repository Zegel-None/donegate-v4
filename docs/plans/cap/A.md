# 能力块 A · 判据冻结 + 人签 + frozenHash —— OSS 对照

标尺：只比「把一条判据在实现前钉死、钉死之后改不动、谁钉的有人」这一件事。星数只算热度。本次**零实测**：没装、没跑过任何候选。

## 1. 我们做了什么（代码即判据）

| # | 实现点 | 守哪条不变量 / 规格节 | 证据 |
|---|---|---|---|
| A1 | `frozenHashOf(obligation)`：去 `frozenHash`/`teeth`/`signedBy` → `sortKeysDeep` 键名递归字典序 → `JSON.stringify` 紧凑 → UTF-8 SHA-256 hex | §2.4 的 `frozenHash`（"判据内容的哈希"）；G-09 精确化 | `skill/hash.mjs:33-36`，排序在 `:18-22`，sha 在 `:12` |
| A2 | 为什么排 `signedBy` 不排 `scopeAck`：签名元数据不属内容；`scopeAck` 属内容（G-10 顺序：先确认→算哈希→签字） | ADR-003；G-10 | `skill/hash.mjs:25-32`、`skill/10-规格缺口定论（技能版）.md:197,202-203,232` |
| A3 | 红测：换签名人不改哈希；改 `scopeAck` 必变哈希；键序无关 | 判据必须能红 | `skill/hash-fixtures.mjs:36-43`、`tests/hash.test.mjs:57-72` |
| A4 | 三步算法逐字入卡（不许自己发明） | §15.1 2.2 | `node-contract/references/模板-contract.json.md:19-23` |
| A5 | `signedBy` 空着 = 未冻结，门 2 不过；`scopeAck.by` 不许是写方自己 | §2.4:149、§15.1:1115 | `模板-contract.json.md:25`、`门2-判据.md:17,32` |
| A6 | 冻结不符 → **无法判断**（INV-06），不是「过期」 | ADR-003:20、§11.1:939 | `设计/adr/003-判据必须冻结且人签.md:20`、`设计/02-规格.md:939` |
| A7 | 冻结**顺序**核验：`run.criteriaHash === frozen`；criteria 变了负样本必须被 ② 拒 | §8.2.2 ② | `tools/verify-spec.mjs:206-224`、负样本 2 在 `:283-302` |
| A8 | 卡级门禁：G-09 读法必须真出现在卡上，且卡引的定论在 `skill/10` 里有出处 | 防「卡改了规矩没跟上」 | `skill/check-cards.mjs:160,169-179` |
| A9 | 独立审计脚本按同一口径复算，green 判：「签名非空 + `frozenHash` 是 64 位 hex」 | 试点读数 | `skill/pilot-gate2-audit.mjs:110`、`skill/pilot-w24-score.mjs:50-52` |

**病灶（先说自己的洞）**：A1 只算哈希，**不算签名**——`frozenHashOf` 里的 `signedBy` 是纯字符串（`hash.mjs:34`），没有任何身份校验。所以这一块防的是「悄悄改」，不防「有人把 `signedBy` 改成业主的名字再刷一遍 `frozenHash`」。ADR-003:38-40 只承认三条漏洞，没写这一条。

## 2. 谁在做同一件事

| 候选 | 对应我们哪一条 | 它做到哪 | 证据 |
|---|---|---|---|
| **Fission-AI/OpenSpec**（75,276★·MIT·source 档） | A4/A5 的**外壳**：结构化文档工件的登记与校验 | `openspec/` 下工件由 `schema.yaml` 声明（`id`/`generates`/`template`/`requires`）；`openspec validate --strict` 非零退出，可当 CI / 钩子门 | 【池内】`26-...jsonl` id=`Fission-AI/OpenSpec`；【池外核】[schema-yaml.md](https://raw.githubusercontent.com/Fission-AI/OpenSpec/e062b9572be933564ba3899d059377dfa1393e32/docs-lab/reference/schemas/schema-yaml.md)（字段表只有 `name/version/description/artifacts/apply`，**无哈希、无签名**）、[cli.md 退出码](https://github.com/Fission-AI/OpenSpec/blob/c04f30e5/docs-lab/reference/cli.md) |
| github/spec-kit（150,691★） | A4 的**文本侧**：把规范做成强制工件 | 四模板 + checklist，「人审后才动代码」；无内容哈希 | 【池内】jsonl id=`github/spec-kit`（`depth:source`） |
| spec-kitty（1,731★） | A5 的**审计轨迹**：reviewer accept/reject 进 git | 验收/评审态入库，但仍靠人点 accept，不是内容指纹 | 【池内】jsonl id=`spec-kitty/spec-kitty`；反证：`open_issues=882` 对 1731★，`4.0.0rc8` 未稳 |
| Pimzino/spec-workflow-mcp（4,305★） | A5 的**审批闸门** | Requirements→Design→Tasks 不批不许下一步；审批是状态位不是指纹 | 【池内】jsonl id=`Pimzino/spec-workflow-mcp`；维护者已暂停、GPL-3.0 |
| openqodex（1,197★） | A6/A9 的**证据必须可校验** | 每条候选必须带引用行且脚本验真、扫描发现必须逐条 confirm/refute，push 前强制过门 | 【池内】jsonl id=`openqodex/openqodex`；Windows 未测 |
| disler/claude-code-hooks-mastery（3,989★） | A5 的**强制点**：把纪律变成钩子 | PreToolUse 拦命令、退出码流控 | 【池内】jsonl id=`disler/claude-code-hooks-mastery`；无 LICENSE，只抄机制 |
| Google EGM（21,433★） | A5 的**人签时机**（规格批准） | 「人在规格上签字之后才实现」；签字是流程动作，没有指纹 | 【池内】`25-Google-EGM...md:15,25,102` |
| —（池内其余 53 个） | 无一对应 | 上下文线 24 个是符号索引；质量线 16 个是跑完之后的静态检查 | 见 `26-...jsonl` 全表 |

## 3. 结论

**局部替代。** 被替代的只有一处：**「什么算一条判据 / 它该有哪些字段」的登记外壳**（A4/A5 的形状）——OpenSpec 的 `schema.yaml` + `openspec validate --strict` 能把「判据工件缺字段就不许往下走」做成非零退出，不必我们自己维护 `模板-contract.json.md` + `check-cards.mjs` 的一部分。

**不被替代的三处（结构上）**：

1. **A1 的归一化口径**：OpenSpec 的 schema 字段表里没有任何内容哈希概念；spec-kit 的 checklist 也只查章节。谁都没有「同一份判据，两个人算出同一个哈希」这个问题，因为它不把判据当可指纹对象。我们被 W24b 实测逼出三种算法→精确化（`skill/10:198-203`，原读法 0/12 命中、精确化后 6/12），这是别家的**问题空间外**。
2. **A3 的红测要求**：判据必须「故意改坏后红过」（AGENTS.md 常驻条款、门 3）。任何 OSS 的 `validate` 都只跑一次绿，不会替你证明这条哈希能红。`hash-fixtures.mjs` 那 7 条断言没有对应物。
3. **A6 的「无法判断」第四态**：我们要求冻结不符 → 无法判断 ≠ 过期（ADR-003:20）。OpenSpec 的退出码只有 0/1/2（`0` 全过、`1` 校验失败、`2` 工具自身失败——见 [@openspec-ui/cli](https://www.npmjs.com/package/@openspec-ui/cli) 与 [cli.md](https://github.com/Fission-AI/OpenSpec/blob/c04f30e5/docs-lab/reference/cli.md)），**没有「基准变了、重跑无意义」这一格**；把它的 1 映射成我们的 1 还是 3，必须在适配层里判，它自己判不了。

**而且我们这一块本身也不完整**：A1 只防改、不防冒名（第 1 节病灶）。所以更准确的说法是——**两边都只做到「防偷偷改」，谁都还没做到「防伪造签名」**；这不是 OSS 能补的，是我们该补的。

## 4. 怎么接（若采纳局部替代）

- **消费者**：只读，不写。契约真身仍是 `contracts/<id>/contract.json`（§2.3 唯一载体），OpenSpec 只拿它的一份**派生副本**。
- **生产者**：`contracts/<id>/contract.json` → `openspec/changes/<id>/criterion.json.md`（一个 change 一个契约）。字段只带 `id/kind/command/expect/frozenHash/signedBy/required/claim/observable/scope/scopeAck/inputClasses/spansContracts/servesSuccessCriterion`（§2.4 全表 + G-01 三件套 + G-10），不新增字段。
- **失败的接法（这是难点，不是白送的）**：`openspec validate` 的 `--strict` 只对**它自己的结构规则**（必填、delta 章节、SHALL/MUST）报 1，**不会**读 `frozenHash` 是否与内容一致——schema.yaml 的字段契约里没有运行钩子（【池外核】schema-yaml.md 全表）。所以接法只能是：
  1. 我们自己的 `frozenHashOf` 复算先行（仍是 A1），不一致 → **`验证脚本` 直接 `exit 3`**；
  2. 再跑 `openspec validate --strict`，**0 → 继续，1 → 当「结构不过」记 1，其它任何退出码 / 空输出 / CLI 不存在 / 非零但无 stdout → 一律 3**。
  3. **禁止 `|| true`、`continue-on-error`**（AGENTS.md）；包装层必须 `execFileSync` 直读子进程码，不经 pnpm（AGENTS.md 已记 pnpm 吞退出码）。
- **守门**：用宿主已有的 PreToolUse 型钩子（`26` 第八节第 5 条抄 hooks-mastery）在读 `contracts/**` 前跑一次复算；**不改、不 fork、不 patch OpenSpec**——只用它发布的 `openspec` CLI 作为黑盒，schema 用 `openspec schema fork` 在自己仓库里留一份（按它的文档，fork 是官方支持的扩展点）。若需改它源码才能有位子放哈希 → **那就是不可替代的一票否决，退回原方案**。
- **落点**：派生副本与 `openspec/` 目录一律当**产物**对待，写进 `.gitignore` 或标注「生成，勿手改」；源头永远只有 `contract.json` 一处（AGENTS.md「一个事实一个家」）。

## 5. 我们凭什么（不可替代处逐条）

- **A1**：「同一内容两个人算出同一个哈希」要求先定义归一化（剔除集、键序、紧凑序列化）。OSS 的工件登记层**不把被判对象当可哈希对象**，做了这一步就等于重写一遍我们的算法——那是我们自己。
- **A2**：`signedBy` 排除、`scopeAck` 保留的取舍，来自 G-10 的「确认→哈希→签字」顺序与 W24b 的 4 份 12 个哈希实测（`skill/10:200-203`）。别家没有这个先后关系问题。
- **A3/A8**：**判据必须能红**。`check-cards.mjs:169-179` 查「卡引的定论真的在 `skill/10` 里」——这是对**文档自身**的门禁，OSS 工具从不审自己的说明书。
- **A6**：四态语义（0/1/2/3，且 3 = 无法判断）与我们 §八 的退出码四值绑定。OpenSpec 是 0/1/2，缺第四态；把「冻结不符」压进 1，就丢掉「重跑无意义」这个信息，正好是 AGENTS.md 禁止的那种「绿着没测」的近亲。

## 6. 风险与反证

| 对象 | 反证（原文引用 `counter` 字段或池外） | 影响 |
|---|---|---|
| OpenSpec | 【池内】「中文实测（腾讯云/InfoQ）称执行全靠 AI 自觉——tasks 交出后跳测试、顺手改无关模块无强制」；「Issue#2032 agent 自批变更」 | **正好打在 A5**：它能校验工件结构，但挡不住 agent 自批。它的「审批」不是我们的人签 |
| OpenSpec | 【池外】[Issue #2195](https://github.com/Fission-AI/OpenSpec/issues/2195)：带 `## DEPRECATED Requirements` 的 delta「validates with exit 0 and archives with exit 0」，「an exit-code-only CI gate stays green」 | **退出码语义本身不可靠**——所以第 4 节要求「非 0 非 1 一律 3」，且不许只信退出码 |
| OpenSpec | 【池外】[commit fe9fe81](https://github.com/Fission-AI/OpenSpec/commit/fe9fe8166a77cff5b33599ba3ff021ab527240a0)：`config.yaml` 解析失败时「Every command ignored an unparseable config.yaml with a warning and exited 0」；[PR #1311](https://github.com/Fission-AI/OpenSpec/commit/5956a8e872f41a8f690922b5c9b6927970252b2a) 的 regression 「the silent-exit-0 bug」 | 同一个病我们也有过（`check-cards.mjs:121-123` 注释里记的 `existsSync` 静默跳过 → 门禁永远绿）。这条是**我们和它共有的类风险**，不是它独有 |
| OpenSpec | 【池外】[Issue #2216](https://github.com/Fission-AI/OpenSpec/issues/2216)：`--strict` 通过但 `archive` 才失败 | 校验点与执行点分离，接法里必须先复算再 validate |
| spec-kit | 【池内】「Issue#75 制造工作的幻觉（一次生成几百个无意义测试）」、「scottlogic 实测约十倍慢」、「Thoughtworks 定级为 spec-first 而非 spec-anchored」 | 直接否掉它作为 A 的替代；「spec-anchored」被降级正好说明**锚定=哈希锚定**这件事没人做到 |
| spec-kitty | 【池内】`open_issues=882` 对 1,731★、`4.0.0rc8` 未稳 | 不选 |
| EGM | 【池内】`25` §四 issue #237：宿主导入 AGENTS.md 导致「零上下文」隔离漏；官方自划三类不适用场景 | EGM 的人签是**流程时点**，与指纹无关，替代不了 A1 |
| 全池 | 【池内】`26` §六：「60 个里没有一个能证明自己降低了翻车率」「tested 0」 | **全部结论只能当「声称」**；本报告无一条实测 |
| 我们自己的反证 | ADR-003:38-40 自认三条漏洞（不看就签、批量签、空判据能过冻结）；本报告另指出**第四条：`signedBy` 可冒名**（`hash.mjs:34` 只把它当字符串剔掉） | 我们这块的「完全替代但不如我们」方向也站不住——双方都不完整 |

## 附：证据档位

- 【一手/池内】`26-AI编程提效工具横评（已装四个之外）.jsonl/.md`、`25-Google-EGM...md`、`D:\research-cand\readmes\`（26 份，**全部为索引/上下文线项目，无一份覆盖 A 的能力**——`_combined.md` 里 `hash` 命中全在 Merkle/索引新鲜度/README 徽章，无一在判据冻结）。
- 【池外】OpenSpec 的 `schema-yaml.md`、`cli.md`、Issue #2195 / #2216、commit fe9fe81、PR #1311、`@openspec-ui/cli` 的退出码表。
- 【未验证】OpenSpec 的 `validate --strict` 是否真的对本仓派生副本给 0/1/2——**没跑过**。
