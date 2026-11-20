# 首批硬砖接口设计单 · Stryker 有牙适配器（`stryker-teeth` · v1.1 终稿）

**状态**：设计定稿（待实现）
**落盘脚本**：`skill/adapters/stryker-teeth.mjs`（目标体量 90–130 行，零第三方依赖）
**遵循协议**：[../../skill/17-砂浆适配器协议.md](../../skill/17-砂浆适配器协议.md)（v1.1 终稿）

---

## 一、职责边界与注册表绑定

- **只做**：按 `--registry-id` 读取 `adapters.registry.json` 中冻结的 `stage` 与 `checkedBy`；确认工作区干净且报告非陈旧；读取 `@stryker-mutator/core` 产出的 `reports/mutation/mutation.json` 与其 `package.json` 实测版本号；将结构化 8 态计数落盘 `observation.json`，工作区锚点落盘 `git-anchor.json`，输出严格九字段 `claim.json`。
- **绝不做**：不接收 `--stage` / `--checked-by` 覆写，不计算 `ratio`，不输出 `teeth` 评级，永不返回 `exit 1`，不修改任何 `contract.json` 或总账。
- **静态固有盲区（登记在 `adapters.registry.json` 的 `blindSpots[]`，不塞 `unresolved[]`）**：
  1. `档 B（Stryker）无法判定 red-wrong-assertion（红灯是否命中目标 assertionId）`
  2. `档 B（Stryker）在隔离副本执行变异，不产生 restore-failed 工作区还原哈希校验`

---

## 二、输入与 8 态映射（严格对齐 `02-规格.md` §6.1）

读取 `reports/mutation/mutation.json` 的 `files[filePath].mutants[]`，每条仅消费 `{ id, mutatorName, status, location }`，统计后写入 `.node-contract/adapters/stryker/observation.json`：

| Stryker 原始 `status` | `observation.json` 键 | 判定核消费语义（由核现算，非适配器输出） | 是否写入 `unresolved[]` |
|---|---|---|---|
| `Killed` | `Killed` | 全部 `Killed` 且总数 > 0 → 满足 `killed` | 否 |
| `Survived` | `Survived` | 存在 ≥1 条 → `survived`（判据无牙） | 否 |
| `Timeout` | `Timeout` | 保守口径：超时不算通过 → `timeout` | 否 |
| `NoCoverage` | `NoCoverage` | 无覆盖 → `no-coverage` | 否 |
| `CompileError` | `CompileError` | 编译错 → `compile-error` | 否 |
| `RuntimeError` | `RuntimeError` | 运行期异常 → `runtime-error` | 否 |
| `Ignored` | `Ignored` | 被配置忽略，禁止静默通过 | **是**（本次运行实际存在时写入） |
| `Pending` | `Pending` | 未完成，核判 `无法判断` | **是**（本次运行实际存在时写入） |

*未知枚举处理*：出现上述 8 态之外的 `status` → 退 **`2`** 并打印 mutant id 与未知值。

---

## 三、命令接口与退出码（三值：`0 / 2 / 3`，无 `1`）

```text
node skill/adapters/stryker-teeth.mjs \
  --registry-id stryker@stage4 \
  --report reports/mutation/mutation.json \
  --out .node-contract/adapters/stryker/claim.json [--dry-run]
```

| 场景 | 退出码 | 要求 |
|---|---|---|
| 工作区干净、报告新鲜、解析成功并落盘严格九字段 `claim.json`（无论 `Survived` 是否为 0） | **`0`** | stdout 打印产物路径与 8 态计数摘要 |
| `--registry-id` 缺失或未在清单登记、未知 Stryker 枚举、坏类型、`protocolVersion` 不兼容 | **`2`** | stderr 点名具体字段或 mutant id |
| 脏工作区（非 `--dry-run`）、报告不存在/不可读/过旧（`mtime ≤ HEAD`）/JSON 截断/缺 `files`、读不到版本号或超出 `testedToolRange` | **`3`** | stderr 明确点名原因与缺失字段 |

---

## 四、输出样例（严格九字段 + 64 位裸小写 hex）

### `.node-contract/adapters/stryker/observation.json`
```json
{
  "subject": "skill/hash.mjs",
  "totalMutants": 2,
  "countsByStatus": {
    "Killed": 1, "Survived": 0, "Timeout": 1, "NoCoverage": 0,
    "CompileError": 0, "RuntimeError": 0, "Ignored": 0, "Pending": 0
  }
}
```

### `.node-contract/adapters/stryker/claim.json`
```json
{
  "stage": 4,
  "tool": "stryker",
  "version": "10.1.1",
  "role": "hard",
  "inputs": [
    { "path": "skill/hash.mjs", "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" }
  ],
  "artifacts": [
    { "path": "reports/mutation/mutation.json", "sha256": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08", "kind": "stryker-mutation-report", "bytes": 312 },
    { "path": ".node-contract/adapters/stryker/observation.json", "sha256": "a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3", "kind": "stryker-observation", "bytes": 196 },
    { "path": ".node-contract/adapters/stryker/git-anchor.json", "sha256": "b5bb9d8014a0f9b1d61e21e796d78dccdf1352f23cd32812f4850b878ae4944c", "kind": "git-anchor", "bytes": 134 }
  ],
  "claims": [
    {
      "text": "skill/hash.mjs 执行 2 个变异体（Killed=1, Timeout=1），明细见 .node-contract/adapters/stryker/observation.json",
      "checkedBy": "c01/crit-hash-teeth"
    }
  ],
  "unresolved": [],
  "degradedTo": "人工按同一格式手写档 A 改坏实验记录（breakPatch 与红绿实测退出码）"
}
```

---

## 五、必配夹具（落 `tests/adapters/stryker/`，由核侧 `--verify-adapters` 统一跑）

1. `flip-killed-to-survived`：改 `Killed` 为 `Survived` → 适配器退 `0` 落盘，**判定核消费后必红（exit `1`）**。
2. `missing-or-stale-upstream`：报告缺失或 `mtime` 早于 `HEAD` → 适配器必退 **`3`**。
3. `truncated-json`：截断 `mutation.json` 或删去 `files` 键 → 适配器必退 **`3`** 且 stderr 点名缺字段。
4. `invalid-registry-id`：传未登记 `--registry-id` → 适配器必退 **`2`**。
