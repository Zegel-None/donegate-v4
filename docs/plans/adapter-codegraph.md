# 首批硬砖接口设计单 · codegraph 影响面与循环依赖适配器（`codegraph-impact` · v1.1 终稿）

**状态**：设计定稿（待实现）
**落盘脚本**：`skill/adapters/codegraph-impact.mjs`（零第三方依赖）
**遵循协议**：[../../skill/17-砂浆适配器协议.md](../../skill/17-砂浆适配器协议.md)（v1.1 终稿）

---

## 一、核心架构使命与职责边界

1. **影响面客观观测**：消费 `codegraph impact` 算出的传递依赖受影响文件集合，写入 `.node-contract/adapters/codegraph/observation.json` 并落盘严格九字段 `claim.json`。
2. **循环依赖客观观测**：消费 `codegraph cycles` 输出，将模块环路原样写入 `observation.json` 与 `claims[]`。
3. **三值退码铁律**：即使检出 ≥1 条循环依赖，适配器也只如实落盘并退 **`0`**；业务是否判红（exit `1`）一律由判定核裁定。
4. **状态不可篡改约束（对齐 `02-规格.md` §十一 L941 与 `tools/classification.json`）**：`runner/engine.mjs` 消费本适配器产物后，**仅对受影响契约/判据附加 `pending-recheck` 标记（使其从 `A1 算数` 路由至 `A4 待重验`、不计入有效通过数），严禁修改该契约既有的「通过」主状态，也不得覆盖或删除历史运行证据**。跨契约影响触发时，同步要求重跑项目级端到端冒烟命令（G-08）以覆盖 L1。

---

## 二、命令接口与退出码（三值：`0 / 2 / 3`，无 `1`）

```text
node skill/adapters/codegraph-impact.mjs \
  --registry-id codegraph@stage4 \
  --changed skill/hash.mjs \
  --out .node-contract/adapters/codegraph/claim.json [--dry-run]
```

> `stage` 与两条声明的 `checkedBy` 绑定（`impact` 与 `cycles`）均从 `adapters.registry.json` 按 `--registry-id` 原样抄录，严禁 CLI 传参覆盖。

| 场景 | 退出码 | 说明 |
|---|---|---|
| 工作区干净、成功拿到 `impact` 与 `cycles` 并落盘合法九字段 `claim.json`（无论 `cycleCount` 是否 > 0） | **`0`** | 客观声明已落盘，交判定核裁决 |
| `--registry-id` 缺失/未登记、坏类型、出现协议禁词、`protocolVersion` 不兼容 | **`2`** | 确定性协议事故 |
| 脏工作区（非 `--dry-run`）、`codegraph` 不在 PATH、读不到版本号或超出 `testedToolRange`、索引不可读/过期、进程超时或 JSON 截断 | **`3`** | 上游不可用，绝不伪装成无影响/无环路 |

---

## 三、输出样例（严格九字段 + 64 位裸小写 hex）

### `.node-contract/adapters/codegraph/observation.json`
```json
{
  "changedFiles": ["skill/hash.mjs"],
  "impactedFiles": ["runner/run-criterion.mjs", "skill/check-reviewpack.mjs"],
  "cycleCount": 0,
  "cycles": []
}
```

### `.node-contract/adapters/codegraph/claim.json`
```json
{
  "stage": 4,
  "tool": "codegraph",
  "version": "1.6.3",
  "role": "hard",
  "inputs": [
    { "path": "skill/hash.mjs", "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" }
  ],
  "artifacts": [
    { "path": ".node-contract/adapters/codegraph/raw-impact.json", "sha256": "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824", "kind": "codegraph-impact-raw", "bytes": 248 },
    { "path": ".node-contract/adapters/codegraph/observation.json", "sha256": "486ea46224d1bb4fb680f34f7c9ad96a8f24ec88be73ea8e5a6c65260e9cb8a7", "kind": "codegraph-observation", "bytes": 146 },
    { "path": ".node-contract/adapters/codegraph/git-anchor.json", "sha256": "b5bb9d8014a0f9b1d61e21e796d78dccdf1352f23cd32812f4850b878ae4944c", "kind": "git-anchor", "bytes": 134 }
  ],
  "claims": [
    {
      "text": "变更 skill/hash.mjs 影响 2 个下游文件，明细见 .node-contract/adapters/codegraph/observation.json",
      "checkedBy": "c01/crit-impact-recheck"
    },
    {
      "text": "全仓检出 0 条循环依赖环路，明细见 .node-contract/adapters/codegraph/observation.json",
      "checkedBy": "c01/crit-no-cycles"
    }
  ],
  "unresolved": [],
  "degradedTo": "人工按同一格式手写受影响文件清单与静态循环引用核查记录"
}
```

---

## 四、必配夹具（落 `tests/adapters/codegraph/`，由核侧 `--verify-adapters` 统一跑）

1. `inject-cycle`：构造 `a.mjs ↔ b.mjs` 循环引用 → 适配器退 **`0`** 落盘 `cycleCount: 1`，**判定核消费后必红（exit `1`）**；若故意屏蔽环路，夹具必红。
2. `missing-codegraph`：`codegraph` 路径指向不存在二进制 → 适配器必退 **`3`**。
3. `truncated-output`：喂入截断的 `codegraph` JSON 输出 → 适配器必退 **`3`** 并报缺字段。
4. `invalid-registry-id`：传未登记 `--registry-id` → 适配器必退 **`2`**。
