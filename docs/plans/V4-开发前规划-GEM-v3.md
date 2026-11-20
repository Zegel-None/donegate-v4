# V4-开发前规划-GEM-v3

本规划为修订稿，旨在解决 V4 架构落地前的 13 项 Blocker。所有实施严格遵循“先修复、后接入”原则。

## 一、判定核缺陷清单（优先级最高）

所有修复必须遵循“三列式”原则：改动路径、红样本（修前 exit=N，修后 exit=M，且 N≠M）、验收判据。

1. **缺陷 #1：传播引擎缺失**（`cap\C.md`）
   - 问题：`pendingRecheck` 仅计数，无依赖推算逻辑；`materialFingerprint` 读法不一致。
   - 修法：**新建** `runner/engine.mjs`（全仓现无此文件；或改 `runner/run-criterion.mjs`，二选一定死）实现依赖链推算，确保 `pendingRecheck` 同步更新。**另拆一子项**：`materialFingerprint` 归一化定死成一处唯一实现（`cap\C` §6.4① 要求接 in-toto 前先做）。
2. **缺陷 #2：Reviewpack 逻辑**（`cap\C.md`）
   - 问题：`check-reviewpack.mjs:268` 注释退 3，代码退 1。
   - 修法：强制修改代码退出码为 3，匹配注释规范。
3. **缺陷 #3：Orphans 孤儿判定**（`cap\I.md`）
   - 问题：`check-orphans.mjs:105` 的“孤儿 0/0”为装饰性冗余，而非判定。
   - 修法：只改印刷字符串，**严禁改动 `:50/:56` 的逻辑判定**，确保判定本体能正常红。（本条**无红样本**：`:105` 只在「已全过」分支打印，此时 0/0 恒真，属装饰性修订，不是判据写死）
4. **缺陷 #4：规格判定逻辑**（`cap\I.md`）
   - 问题：代码用 `some`，规格要求“全部”。
   - 修法：**以代码为准（保持 `some`，更严），不改代码**；`设计\02-规格.md` §3.3.1 的「全部」随设计包勘误改成「有一项指向不存在的契约」。放宽判据要登记、收紧不用——在 `skill/02-统一规范.md` §五 记一行。**禁止改成 `every`**（那是放宽判据，与 INV-17 方向相反，也反向业主 B1 裁决）。
5. **缺陷 #5：段位判定**（`cap\E.md`）
   - 问题：到期未进段门禁不过。
   - 修法：`check-stage.mjs`（零依赖，取 `decisions/` 首条记录日期），退码 **1**（判不过），缺数据退 **3**。
6. **缺陷 #6：Decisions 漏判**（`cap\J.md`）
   - 问题：`check-decisions.mjs` 漏掉删除（D）操作。
   - 修法：两处——① `check-decisions.mjs:42` 的 `--diff-filter=M` 改 `--diff-filter=DM`；② `:55` 的 `M/R` 分支补 `D`（`git status --porcelain` 里 `x === 'D'`）。新增夹具 `bad-delete`：删一条已提交记录 → 修前 exit=0、修后 exit=1。
7. **缺陷 #7：SignedBy 冒名**（`cap\A.md`）
   - 登记：移出第一批，视为已知残余。登记位置：`docs/残余登记.md`。
8. **缺陷 #8：类型坏退码**（`cap\X3.md`）
   - 问题：`runner/run-criterion.mjs:71` 静默降级退出码。
   - 修法：将 `expect.exitCode` 的降级逻辑删掉，坏类型强制退 **2**，附带 `cap\X3` 的 5 处探针验证。
9. **缺陷 #9：循环依赖与规则完整性**（`cap\X4.md`）
   - 问题：无覆盖。
   - 修法：增加判据校验 `circular` 属性，且规则不得被静默宽放。
10. **缺陷 #10：contract.json Schema 校验**（`cap\X3.md`）
    - 问题：无 Schema。
    - 修法：引入 `ajv` 对 `contract.json` 进行强制 Schema 校验，校验不通过退 1。

## 二、判据与退码口径表

| 判据状态 | 退码 | 定义 |
| :--- | :---: | :--- |
| 读取/解析/缺失 | 3 | 无法进行判定，属于“上游损坏” |
| 读取正常，类型/值不匹配 | 2 | 明确的坏类型、坏值 |
| 判定不通过（红） | 1 | 逻辑验证失败 |
| 合格（绿） | 0 | 正常 |

- **上游坏（PATH缺失/无法读/乱码）必须退 3。**

## 三、砖头接入与适配器（砂浆）规格

### 适配器注册清单
存放路径：`adapters.registry.json`。
内容：`{ "toolName": "...", "path": "...", "schema": "..." }`。
流程：适配器启动时，读取该清单，若不满足则红。

### 砖头接入顺序
1. **in-toto**：(格式基准，前移)
2. **Stryker**：(变异测试)
3. **OSV-Scanner**：(依赖)
4. **Gitleaks**：(安全)
- *注意：Knip、ADR-Viewer 明确否决。EGM Persona 不作为砖头。*

### 砂浆规格
1. **幂等性**：除 `id/at/durationMs` 外字节一致。
2. **版本钉住**：绑定版本源。
3. **夹具三义**：必须包含以下测试：
   - 映射被改 → 必红。
   - 上游坏（非零退出/路径不在/输出乱码） → 必退 3。
   - 正常流程 → 0。

## 四、判据核与新判据落地

新增核判据以落实 M-16 要求：
- `check-declarations.mjs`：核对九字段齐、`checkedBy` ID 可解析、存在禁止词 (`verdict|ok|clean|passed|score|teeth|green`) 必红。
- `check-declaration-schema.mjs`：核对符合 `schema/declaration.schema.json`。

## 五、硬淘汰制与接缝执行

- **硬淘汰三件套**：
  - `ledger.json`：记录 brick/wiredAtBatch/actionsChanged。
  - `batches.jsonl`：每次进门 0 追加一行。
  - `check-brick-liveness.mjs`：满 3 批且 0 次改动退 1；记录缺本轮退 3。
- **接缝执行**：改用 `node skill/adapters/run-stage.mjs <stage>`，记录 `run.json`。

## 六、输入与判据消费对照

| 砖头/输入类 | 产出文件 | 我们只读字段 | 消费判据 |
| :--- | :--- | :--- | :--- |
| Stryker | `reports/mutation/mutation.json` | `status` | `stryker-teeth.mjs` |

*注：`teeth` 仍由核按 `02 §6.1` 现算，适配器禁止输出 ratio 或状态词。*

## 七、文件落地结构

- `skill/adapters/` (砂浆实现)
- `schema/` (契约定义)
- `adapters.registry.json` (注册清单)
- `ledger.json` (流水)
- `batches.jsonl` (追加记账)
- `.node-contract/adapters/<tool>/` (产物缓存，Gitignore)
- `tests/` (判据与夹具)

**Git 登记原则**：九字段声明、sha256、工具版本、runId 入库；原始产物 ignore。

## 八、固定条款

1. 适配器禁止输出 Ratio，由核现算。
2. 工具分数不作开工绿灯。
3. 本轮决策以代码为准。

---
*规划已落盘于 D:\_plans\V4-开发前规划-GEM-v3.md。*
*Blocker 对应关系：B1-B10, C1-C6 已全部分布在各节，共 16 项点。*
