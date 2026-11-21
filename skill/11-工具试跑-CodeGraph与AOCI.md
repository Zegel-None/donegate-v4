# 11 · 外部工具试跑：CodeGraph 与 AOCI-CODE

**为什么有这份**：业主 2026-11-19 要求「用新装的 CodeGraph 和 AOCI-CODE 把项目过一遍，看会不会有助于找问题」。**结论先给**：**CodeGraph 现在就有用**（当场找出 4 处死代码 + 11 份重复哈希助手，已据此改代码）；**AOCI-CODE 现在不产出缺陷**，它是「认知层索引」，要用得先接 MCP 再花约 6 轮模型作者化，本项目暂时用不上。

**跑在哪**：**仓库副本** `D:\scratch\zegel-v3-probe`（robocopy 全量复制，排除 `.git`/`.arch`/`.dsh`/`_备份`，223 个文件）。**不在版本库上跑**——两个工具都会往仓库根写状态目录（`.codegraph/`、`.aoci/`、`aoci.txt`），会污染「工作区干净」这条不变量。

---

## 一、两个工具是什么（实测，不是听说）

| | **CodeGraph** | **AOCI-CODE** |
|---|---|---|
| 版本 | `1.6.3` | `0.2.0-rc2`（commit `51ca8c2`，2026-11-17 构建） |
| 路径 | `C:\Users\Zegel\AppData\Local\codegraph\current\bin\codegraph.cmd`（自带 node v26） | `C:\Users\Zegel\AppData\Local\Programs\aoci\aoci.exe`（单文件，无依赖） |
| 是什么 | **代码智能 / 知识图谱**：索引符号与调用边，给 `query` / `explore` / `context` / `callers` / `callees` / `impact` / `node` | **离线认知层**：维护仓库根的 `aoci.txt` + `.aoci/`，把「每个文件是什么」写成 Entry 并校验绑定；**自己没有模型**，Entry 由宿主模型通过 MCP 写 |
| 落地方式 | `.codegraph/codegraph.db`（SQLite） | `.aoci/` + `aoci.txt` + `AGENTS.md` 托管块 + `.gitattributes` |
| 对项目的侵入 | 新增一个状态目录 | 新增状态目录 + 改 `AGENTS.md` + 新增 `.gitattributes` |

## 二、CodeGraph：跑了什么、找到什么

```text
codegraph init .     → 34 个文件、1087 节点、1909 边、1.4 秒
codegraph status .   → function 188、import 115、constant 661、variable 89
```

**它只索引 JavaScript（34/223 个文件）**——本项目的规则全在 Markdown（设计包、30+ 张卡、handoff），**这些它一个都不看**。所以它的射程就是「自动化那一层」：`skill/*.mjs`（28 个检查器与评分器）、`tools/*.mjs`、`runner/*.mjs`。

用它的索引做两个查询（零入边＝没人调用；同名函数＝跨文件重复），**当场给出两组可核的问题**：

### 2.1 死代码 4 处（真仓库逐条核过，已删）

| 文件:行 | 函数 | 真相 |
|---|---|---|
| `skill/pilot-w16-score.mjs:62` | `region(t, from, to)` | 2026-11-19 我把「区域切分」换成 `verdictOf` 之后**忘了删**，三提交都带着它 |
| `skill/check-judge.mjs:26-27` | `pass(k)` / `fail(k, w)` | 重构后改成直接给 `rows[...]` 赋值，这两个包装函数再没人调用 |
| `skill/check-orphans.mjs:28-29` | `pass(k)` / `fail(k, w)` | 同上 |
| `skill/pilot-card-agg.mjs:12` | `pct(n, d)` | 定义了，一处调用都没有 |

**这四处我读过源码、跑过十二条检查都没发现**——十二条检查只看「文档与代码是否自洽」，不看「代码里有没有死函数」。这是 CodeGraph 第一处实打实的增益。

### 2.2 重复实现：11 份 SHA-256 助手、3 类变体

| 变体 | 出现在 | 差异 |
|---|---|---|
| 全长 `.digest('hex')` | `check-arch-graph` `check-reviewpack` `pilot-score` `pilot-score-fixtures` `pilot-w15-score` `pilot-w22-score` `pilot-w24-score` `verify-spec` `run-criterion` | 基本一致；`run-criterion` 多一个 `s ?? ''` 空值守卫（其余传 `undefined` 会抛） |
| **截断 12 位** | `install-skills` | 用它**比较两份文件是否一致**（`sha(a) !== sha(b)`）——48 bit 碰撞概率可忽略，但**这是拿截断哈希做判定** |
| **截断 16 位** | `pilot-gen-judge` | 只用来造夹具里的假 git 索引与版本区间，纯展示 |

**判定**：**当前没有现网 bug**，但这是真实的统一化债务——今天刚改过一次哈希规则（`skill/10` G-09 精确化），**改一次要动 11 个文件**，漏一个就出现「同一套东西两套哈希」。**本轮不动它**（改 11 个文件要配套改评分器与新波次复验，属于独立一轮的活），登记为待办。

## 三、AOCI-CODE：跑了什么、为什么现在用不上

```text
aoci init --repo <副本>   → 生成 .aoci/ + aoci.txt（骨架）+ AGENTS.md 托管块 + .gitattributes
aoci scan                 → 基线 228 个文件（187 ms）
aoci verify / check       → 「Volumes v1 结构有效」，但 224 个文件缺 Entry、需要模型作者化
aoci status --deep        → 直接报错：cannot modify Volumes v1 formal cognition
```

**它自己说得很清楚**（`--help` 原话）：`aoci` is a dependency-free offline tool **with no model client of its own: the host's model writes the index through the MCP tools**。也就是说：

1. **它不会「发现问题」**。它的产出是「每个文件一条可校验的 Entry」，作用是**让 Agent 不必读完整个仓库就知道哪份文件管什么**。
2. **要用它就得先进作者化流程**：224 份文件、按它给的批设置约 **6 轮**（`code_cognition_parallel_batches 4` 时约 3 轮/会话 × 4 会话）。
3. **接进本机要动 MCP 配置**：`aoci mcp` 是 stdio server，要写进 DSH 的 MCP 条目并重启宿主——**本轮没做**，只在副本上做了离线部分。
4. **一个工具缺陷如实记**：`aoci status --deep` 在**刚 init 完的干净仓库上直接报错**（`cannot modify Volumes v1 formal cognition`），说明这条命令试图走写路径；`status`（不带 `--deep`）正常。rc2 版本，遇到的人可以避开 `--deep`。

**它的潜在价值（对我们是两处，不是找缺陷）**：
- 替代 handoff §零 里「必读 N 份」的一部分：新会话先读 `aoci.txt` 再按需展开，而不是人肉维护 09 那一串必读表；
- 文件改动后 **stale Entry 报警**——比我们现在的 `check-rot`（只核文档里的数字与实际值）覆盖面大。

**但要注意它的前提**：它靠「模型为每个文件写一条 Entry」，而本项目的核心风险恰恰是**模型自述不可信**（`07-结论`：压得住代码与判据，压不住文档与交接）。**拿它当导航可以，拿它当「文档层已核实」的证据不行**——那会把 `INV-01`（状态只有一个来源）的坑再挖一遍。

## 四、怎么复跑（不进版本库）

```powershell
$cg = 'C:\Users\Zegel\AppData\Local\codegraph\current\bin\codegraph.cmd'
$aoci = 'C:\Users\Zegel\AppData\Local\Programs\aoci\aoci.exe'
# 1) 先做副本（两个工具都往仓库根写状态目录）
robocopy 'D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V3' 'D:\scratch\zegel-v3-probe' /E /XD .git .arch .dsh _备份 /NFL /NDL /NJH /NJS /NP
# 2) CodeGraph：建图 → 查重复符号 → 查死代码（死代码要走索引库，见 §二）
& $cg init 'D:\scratch\zegel-v3-probe'
& $cg query readMaybe -p 'D:\scratch\zegel-v3-probe' -l 20
& $cg status 'D:\scratch\zegel-v3-probe'
# 3) AOCI：初始化 → 基线 → 治理状态（status --deep 会报错，别用）
& $aoci init --repo 'D:\scratch\zegel-v3-probe'
& $aoci scan --repo 'D:\scratch\zegel-v3-probe'
& $aoci verify --repo 'D:\scratch\zegel-v3-probe'
```

**想在本机常驻**（要业主点头，涉及改 MCP 配置 + 重启宿主）：
```text
CodeGraph：`codegraph mcp` 作为 MCP server 接进 DSH；并把 .codegraph/ 写进 .gitignore
AOCI     ：`aoci mcp --repo <项目根>` 同上；aoci.txt / .aoci/ 按它自带的 .gitignore 规则处理
```

---

*本轮结论一句话：**CodeGraph 现在就该用（它的「零入边 + 同名函数」两个查询，是本项目现有十二条检查覆盖不到的盲区）；AOCI 先不动，等有人愿意接 MCP 并付出约 6 轮作者化，再用它换 handoff 的必读表。***

---

## 五、补记（2026-11-19 19:40，按业主「按你推荐的来」执行后回头更正）

### 5.1 CodeGraph 的 MCP **本来就已经接着**，我先前那条配置是重复的，已撤回

写上一版时我只查了 CLI，没意识到**本会话里 `codegraph_explore` 这个 MCP 工具一直是可用的**（它的服务端「没有默认项目」，按 `projectPath` 逐次调用）。于是我在 `%DSH_HOME%\profiles\web\cordis.patch.yml` 里又加了一条 `mcp-codegraph`——**那会撞 serverName**。已按备份 `cordis.patch.yml.bak-20261119-before-codegraph` 还原，YAML 复核：11 个顶层条目、`codegraph` 字样 0 处。

**顺带记两个坑**（是给以后真要配 MCP 的人）：① 它自己 `codegraph install --print-config dsh` 给的片段是 `command: codegraph` + `args: [serve, --mcp]`，但 `codegraph` **不在 PATH 上**；② Windows 上 `spawn('…codegraph.cmd')` **直接 EINVAL**（实测），必须要么套 shell、要么改用自带 `node.exe` + `lib/dist/bin/codegraph.js`。我用后者跑通了握手（`serverInfo: codegraph 1.6.3`，`tools/list` = 1 个工具）。**结论：这条不要自己加，会话里已有。**

### 5.2 真仓库现在有索引了

`codegraph init .` 在 `DSH-ZegelUI V3` 上建了索引：**34 文件 / 1081 节点 / 1903 边**（比副本少 6 个节点，就是本轮删掉的那 4 个死函数）。`.codegraph/` 已在 `.gitignore` 里，`git status` 干净。以后可以直接 `codegraph_explore` 按 `projectPath` 查本项目，不必再复制仓库。

### 5.3 第三件事已办：11 份哈希助手 → 1 份实现

| 项 | 结果 |
|---|---|
| 新增 | **`skill/hash.mjs`**：`sha256`（含空值守卫，取代 9 份手写）、`sha256Short(value, len)`、`sortKeysDeep`、**`frozenHashOf(obligation)`**（G-09 精确化的唯一实现） |
| 新增 | **`skill/hash-fixtures.mjs`**：17 条断言，含「排除 signedBy 所以换签字人不变哈希」「改 claim/scope/scopeAck 必变」「按旧读法算会与现读法在 signedBy 上分叉」——**这几条就是能红的那几格** |
| 改 | **10 个文件**删掉本地 `const sha/sha256 = …`，改为 import：`check-arch-graph` `check-reviewpack` `install-skills`（保留 12 位 policy alias）`pilot-gen-judge`（16 位 alias）`pilot-score` `pilot-score-fixtures` `pilot-w15-score` `pilot-w22-score` `pilot-w24-score`（改用 `frozenHashOf`，不再本地重写迭代器）`runner/run-criterion` |
| 不动 | **`tools/verify-spec.mjs`** 仍自带一份——`tools/` 属于设计包，按硬约束要动它得走勘误分支。**这是有意的遗留，不是漏改**：现状是「10 合 1 + 1 留在发布包里」 |
| 验证 | 十二条全绿；`hash-fixtures` 全过；`pilot-score-fixtures` 有牙；`runner/self-test` 6/6；**既有波次读数逐列与统一前完全一致**（W16、W16b/A、W17、W24、W24b，含 W24b 的 frozenOk 2/4） |
---

## 六、CodeGraph 的最终定位（2026-11-19 22:30 定）

业主问要不要把它「融合进流程」。**答案：把它的价值吸收进判据，工具本身不进必跑清单。**

- **已吸收**：`skill/check-symbols.mjs`（零依赖）做三件事——零引用函数、同名不同体、**同体不同名**（后两条 CodeGraph 做不到）。
- **留给它**：开发期看 blast radius（谁调用、改一处影响谁）与依赖环。这是本项目工具链没有的能力，但**不适合当判据**——它要建索引、索引会过期，而且只有本机能跑。
- 分发包不带它：分发包是 skill，不是工具链。
- 取证与红测见 [08 §60](08-试点读数.md)。
