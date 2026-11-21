# 能力块 G · 六道门 + 门禁可执行形态 · 与开源项目池对照

> 简写：`SKILL.md`/`02-规格.md`/`check-*.mjs` 均指 `D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V3` 下同名文件。只读评审，未改仓库文件；不打分。

## 1. 我们这块到底做了什么

**六道门各自判什么**（`SKILL.md:15` 定义六道门的名字，`02-规格.md` 给条件）：

| 门 | 判什么 | 证据 |
|---|---|---|
| 门 0 起手 | 判「有没有资格开始这一轮」，四条全能从文件/哈希/缺口顺序判出 | `02-规格.md:1082-1098` |
| 门 1 基线 | 跑冒烟确认动手前项目是绿的，红就先修基线、这轮不接新活 | `SKILL.md:39`、`SKILL.md:62`（规格节号标「§9.1 第 2 步」，**该节正文没有门禁化条款**，见风险 R4） |
| 门 2 判据 | 九条 + 分段生效（T1a 3 条 → T1c 8 条 → T1 9 条，超时未进段直接不过） | `02-规格.md:1108-1122`、`02-规格.md:1152-1169` |
| 门 3 有牙 | 改坏实现，判据必须真红；变异体状态八值表、`timeout` 本设计单列不计有牙 | `02-规格.md:438-476` |
| 门 4 证据 | 材料指纹、过期传播；数字与断言必须可重算（4.4a/4.4b） | `02-规格.md:1223` 起 |
| 门 5 复核 | 另一个会话/厂商模型只看得见判据原文与运行输出，只答 pass/fail/unknown | `02-规格.md:572-645` |

**「门禁」在我们这里是判据脚本，不是钩子。** `SKILL.md:15` 原话：「它没有钩子，没有拦截器，也没有替你采集证据的运行器……每一道都只是你走到那一步必须自己回答的问题」。`SKILL.md:19` 把「门禁拦得住」列进**三件它硬做不到**的事，补救办法只是「跳过哪道门就写一个 `skipReason`」。`SKILL.md:126` 再警告「要是把这里当门禁用，结果比不用更糟：它没有拦截，却会让你以为自己被拦住了」。

**所以实际形态是三件东西：**
1. **判据本体 14 个脚本**（`SKILL.md:106-109` 只列 4 个；实为 11 个 `skill/check-*.mjs` + 3 个 `tools/*.mjs`），全部零外部依赖（`import` 只有 `node:` 内置与 `./` 本地），全可 `node x.mjs` 直跑。
2. **四值退出码**（`02-规格.md:648-668`：0 通过 / 1 判定为否 / 2 确定事故 / 3 无法判断），且写进 `INV-10`（`02-规格.md:46`）「1 与 3 不许合并，2 不许降级」。
3. **有牙 = 判据自己得先红过**（`02-规格.md:438-460`）；4 个脚本带自测分支（`check-rot.mjs:454`、`check-package.mjs:4`、`check-skills.mjs:79`、`check-intent.mjs:3`）。

**一句话：我们做的是「判据的定义 + 一条能被直读的退出码语义」，把「谁来拦」整块留给人的自觉。**

---

## 2. 谁在做「门」这件事——必须拆成两层答

**A 层·门的容器（谁能够在不合规时真的挡住动作）**

| 容器 | 它拦在哪 | 它带的判据内容 | 证据 |
|---|---|---|---|
| **pre-commit**（`pre-commit/pre-commit`）【池外】 | git commit 之前 | 无，只跑你配的 hook | 全过退 0、任一失败退 1（[Jenkins 集成说明](https://www.volcengine.com/article/3519520)） |
| **husky** + lint-staged【池外】 | git commit 之前 | 无 | 只有 hook 里最后一条命令退 0 才放行——有仓库因此「失败的 lint-staged/tsc 被静默放行」，补 `set -e` 才收紧（[CodePilot/.husky/pre-commit](https://github.com/op7418/CodePilot/blob/1ae6d76de6993377dab961eacf04927babd99eb1/.husky/pre-commit)） |
| **lefthook**【池外】 | commit / push | 无 | `parallel: true` 下「最后一个子命令退 0 提交照样过」（[evilmartians/lefthook #961](https://phillipring.com/evilmartians/lefthook/discussions/961)） |
| **GitHub branch protection / rulesets**【池外】 | merge 之前 | 无，只认「某个 status check 绿」 | `required status checks` 是规则集里的一格配置（[podverse BRANCH-PROTECTION](https://github.com/podverse/podverse/blob/9d5052e9675d51363b278ab7a6591f142bdd3edc/docs/repo-management/BRANCH-PROTECTION.md)） |
| **openqodex**【池】 | push 之前 | 自带：确定性 scanner + 每条发现必须 confirm/refute + 引用行验真 | `26-…md:60`、`26-…jsonl` 该行 |
| **claude-code-action**【池】 | PR 上 | AI 审查清单（提示词层） | `26-…md:83` |
| **hooks-mastery**【池】 | PreToolUse（工具执行前） | 13 个钩子脚本示例，**无许可证文件** | `26-…md:84`「抄机制，别搬代码」 |

**B 层·门的内容（判据定义，O 不 O 都不影响「谁拦」）**

| 项目 | 它定义的判据 | 证据 |
|---|---|---|
| **SonarQube Quality Gate**【池】 | 40+ 语言确定性分析 + 门禁条件；默认新行不足 20 时覆盖率与重复率条件**整条不评估** | `26-…md:58`、[fudge factor 文档](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-organization/setting-config-at-org-level/quality-standards.md)、[实测文](https://raw.githubusercontent.com/pproenca/dot-skills/refs/heads/master/skills/.experimental/sonarqube-ai-slop-gate/references/blind-fudge-factor-skips-small-changes.md) |
| **Danger JS**【池外】 | Dangerfile 自定义规则，产出 `fail`/`warn`/`message` 三档，`fail` 会让 CI 失败 | [danger.systems/js](https://danger.systems/js/)、[Violation 参考](https://danger.systems/js/reference) |
| **reviewdog**【池外】 | **不定义判据**，只把任意 linter 输出按 diff 过滤后回帖 | `filter_mode=added`/`fail_on_error`（[action 文档](https://github.com/marketplace/actions/run-rubocop-with-reviewdog)） |
| **Nx / Turborepo**【池外】 | 任务图 + affected + 缓存；失败任务→整跑非 0 | turbo 把每个 task 退出码记进 RunSummary（[PR #4344](https://github.com/vercel/turborepo/pull/4344)）；Nx 曾把信号崩掉的子进程退出码误判为 0 并**按成功存入缓存**（[#33163](https://github.com/nrwl/nx/pull/33163)）——正是 `02-规格.md:391` 说的「哪一层的码不可控」 |
| **SuperClaude / agent-os**【池】 | 无判据，只有人格与 standards 注入 | 池内自己判「提示词集合而非流程闸门」（`26-…jsonl` 该行）；`26-…md:106`「强制力止于提示词」 |
| **我们的 14 个脚本** | 全是判据定义 | 见 §1 |

**结论：容器层 OSS 已经饱和且比我们强（我们在这层是零）；内容层 OSS 一件也没有我们这套判据。**

---

## 3. 结论（四选一）

**`局部替代（明确哪部分）`** —— 分两部分：

- **门的容器：完全替代，而且我们本来就没有。** 可以直接用 pre-commit 或 husky+lefthook 做本地、用 branch protection 做远端。
- **门的内容：无替代。** 六道门判的对象是 `INTENT.md`/`CONSTRAINTS.md`/`contract.json`/`teeth`/`evidence/` 这套**只有我们有的工件**；OSS 的门禁工具判的是 linter 输出、覆盖率、重复率、依赖图，**没有一个认识我们任何一个字段**。

---

## 4. 12 条判据逐条：哪条可换、哪条只能自留

| 我们的判据 | 判什么（出处） | 可换的成熟工具 | 判定 |
|---|---|---|---|
| `check-cards` | 骨架四段、禁用旧措辞、链接可达、字数 400–1200、frontmatter、定论落地 | markdownlint（规则化 Markdown）；`remark-lint`；字数可用任意脚本 | **部分可换**（链接/字数），**骨架四段与禁用措辞只能自留**（`check-cards.mjs:29`、`:22`） |
| `check-intent` | INTENT 四节逐字 + CONSTRAINTS 行首要「不许/必须」 | 无。这是我们的对象契约 | **自留** |
| `check-decisions` | decisions/ 只许新增不许改写（`git log --follow --diff-filter=M`） | **无**。Danger 可写，但要把 git 历史谓词自己写进 Dangerfile | **自留**（`check-decisions.mjs:8-11`） |
| `check-judge` | 判定书五项三值、unknown 举证、退出码对应 | 无 | **自留** |
| `check-reviewpack` | 复核包只许五类、MANIFEST 哈希闭合 | 通用哈希清单工具（`sha256sum -c` 类）能替**清单闭合**那一行 | **小部分可换**，五类/第六类判据**自留** |
| `check-orphans` | 契约↔功能两向孤儿 + `source` 非空 | 无（这是我们的图，不是模块图） | **自留** |
| `check-plan` | 派工单里引用的规格节号能否解析 | markdown 锚点检查器（`lychee` 的 fragment 检查）能覆盖「节号可达」 | **部分可换** |
| `check-arch-graph` | solid 绑真实文件 + sha256 指纹 + 探针退出码 0 | **部分可换**：`lychee`/`markdown-link-check` 替「绑定存在」 | 指纹与探针语义**自留** |
| `check-skills` | SKILL.md frontmatter 能不能被 DSH 加载器认出 | 无（DSH 专属） | **自留** |
| `check-symbols` | ①零引用函数 ②同名不同体 ③同体不同名 | **①→knip**（`26-…md:71`）；①→`ts-prune`/`eslint-plugin-unused`；②③**无对应** | **部分可换**，②③自留（作者的实测理由：CodeGraph 只认同名，`check-symbols.mjs:5-7`） |
| `check-dist-doc` | README 里的数字与仓库实际值对账 | 无（`check-rot.mjs:1-6` 明确说 check-rot 抓不到这类） | **自留** |
| `tools/check-package` | 设计档案齐、链接可达、ADR 五段齐 | `lychee` 替链接一行 | **链接可换，其余自留** |
| `tools/verify-spec` | 规格表 ↔ `classification.json` ↔ 分类器 三方一致 | 无 | **自留**（`verify-spec.mjs:7-11`） |
| `tools/check-rot` | 13 类「文档声称的当前状态 vs 实际值」 | **markdownlint 全替不了**；`lychee` 只覆盖其中的链接类 | **自留** |

替换前后一句话对照：
- `check-symbols` ①→`knip`：**换得动**，但 knip 只管 JS/TS、报的是「未用导出/依赖」，报不出「同名不同体」，②③只能留（`check-symbols.mjs:5-7`）。
- `check-rot` → `markdownlint`/`lychee`：**换不动**。前者判排版风格，后者判「文档写的『13 条 ADR』与盘上真实 ADR 数是否相等」（`check-rot.mjs:200`、`:344`），谓词不同域，不是强弱问题。（原文如此）

---

## 5. 我们凭什么：「能红 + 零依赖 + 四值退出码」OSS 能不能同时满足

**结论：不能，一件也不行。** 三项逐项核：

| 要求 | 我们的实现 | OSS 门禁工具的实际形态 |
|---|---|---|
| **零依赖** | 14 个脚本 `import` 只有 `node:` 内置与相对路径，无第三方包（逐个扫过）；`package.json` 写明「十二条必跑判据仍是零依赖的 node 直跑脚本，不读这里」 | pre-commit 必须装 Python 包；husky/lefthook 是 npm/go 二进制；SonarQube 要扫描器+服务端；Nx/turbo 是成套框架。**没一个「装了 Node 就能跑」** |
| **退出码四值** | `02-规格.md:648-668` 四个码四义，`INV-10`（`:46`）把它写成不变量，「2 不许降级成 1 或 3」 | pre-commit **只认非零**，把 1/2/3 压成同一个「失败」；更糟的是它**鼓励把 3 改成 0**——有工具专门写 wrapper 把退出码 2 变 0，理由是「一个因为用户无法处置的原因阻止提交的 hook，一小时内就会被卸载」（[mcp-migrate precommit.py](https://github.com/mercael91/mcp-migrate/blob/1390bf97e9b6bfd9ce34551b9dcce7e707cb26ac/src/mcp_migrate/precommit.py)）。SonarQube 是 pass/fail 二值 + fudge factor 静默跳过（见 §2）。Danger 有 `fail/warn/message` 三档但**没有「无法判断」格**，且 `warn` 默认不挡。reviewdog 的 `fail_on_error` 是布尔。turbo/Nx 记 task 退出码，但那是**任务框架**的码，不是判据的码，且已出过「崩掉的子进程被记成成功」的实测（[#33163](https://github.com/nrwl/nx/pull/33163)） |
| **能红** | 4 个脚本带自测分支；门 3 把「改坏它必须红」做成流程（`02-规格.md:438-447`） | Danger 规则可以写「永远 fail」来证明会红，但**没有任何 OSS 工具要求「这条判据自己红过一次」**；反向证据在池内：`26-…md:106` 记「装了不等于生效」，`26-…md:128` 记 SonarQube 默认配置「新代码不足 20 行时跳过覆盖率与重复率条件，等于绿着没测」 |
---

## 6. 风险：改用 pre-commit / CI 当门，会撞碎 §零 那句自述

**会，而且是三处硬冲突，不是措辞软冲突。**

| # | 冲突 | 证据 | 必须同时改什么 |
|---|---|---|---|
| **R1** | `SKILL.md:15`「它没有钩子，没有拦截器」是**声明性事实句**，一旦装了 pre-commit 就是假话 | `SKILL.md:15`、`SKILL.md:19` | 改 §零：把「没有钩子」改成「判据本身无钩子；仓可选装钩子，装了之后钩子只拦 commit，不替代六道门」。**不许只改钩子不改文档**——这正是 `SKILL.md:2`「一个事实一个家」要防的漂移 |
| **R2** | `SKILL.md:126`「你要是把这里当门禁用，结果比不用更糟」——装了钩子后这条警告自己变成错的 | `SKILL.md:126` | R1/R2 是同一段，一起改，别两处各写一半 |
| **R3** | 四值退出码会被容器**压扁**：husky/lefthook 只认最后一条命令；pre-commit 把 1/2/3 一律当失败；SonarQube 连「20 行以下不判」 | §5 表；[lefthook #961](https://phillipring.com/evilmartians/lefthook/discussions/961)、[CodePilot `.husky/pre-commit`](https://github.com/op7418/CodePilot/blob/1ae6d76de6993377dab961eacf04927babd99eb1/.husky/pre-commit) | 钩子里**必须一条一调、每条自己接**：`node check-x.mjs; c=$?; [ $c -eq 3 ] && exit 3` 这类显式透传；禁止在同一条 hook 里串多条命令（否则只看最后一条）。这条要写进 `02-规格.md` §八，因为 §八 现在只规定「判据怎么退」，没规定「容器怎么接」 |
| **R4** | 门 1 的规格依据是悬空的：`SKILL.md:39` 标「§9.1 第 2 步」，但 `§9.1` 正文（`02-规格.md:864` 起）是七步流程，**没有门禁化条款**。一旦把门 1 接进钩子，这条悬空参照会变成「钩子在执行一条规格里不存在的规则」 | `SKILL.md:39` vs `02-规格.md:864` | 接钩子之前先给门 1 补一条 §15.x 条件，否则钩子无从判 |
| **R5** | `.husky/pre-commit` 在 V2 里已经存在（`node scripts/run-gates.mjs`），V3 没有。跨版本口径不一致 | V2 `.husky/pre-commit` 实读；V3 `.husky` 不存在 | 若要接，先定「门禁住在哪一层、V2/V3 同一口径」 |

**另外一条与 §零 同性质的风险**：外部审计已指出「规格、图、检查脚本分别表达了不同规则」，继续加层会增加人工同步位置（`02-规格.md:831-837`）。加钩子 = 又加一个「表达规则的地方」——**钩子只调判据、自己一条判据都不定义**（推荐），否则它迟早成为第五个真相来源。

---

## 收束

- **容器层**：OSS 完全够用，直接选 pre-commit（跨语言、纯退出码语义最贴近我们）或分支保护做远端；**我们在这层没有任何自研资产可保**。
- **内容层**：12 条里能被成熟工具接走的只有三类横切检查——**链接可达**（lychee）、**JS/TS 零引用导出**（knip）、**清单哈希闭合**（sha256sum 类）；其余 10 条判的是我们自己的工件形状，`markdownlint`/`SonarQube`/`Danger` 一条也对不上。
- **不能同时满足的**：`零依赖 + 四值退出码 + 判据自己必须红过` 这个三元组，OSS 门禁工具一件都不满足；pre-commit 体系甚至会主动把「无法判断」改写成「通过」。
- **真要接**：先改 `SKILL.md` §零 与 `SKILL.md:126` 两处自述，同时改 `02-规格.md` §八 补「容器如何透传四值」，并给门 1 补规格依据（R4）——**三处一起改，缺一处就是新的漂移点**。
