# V4 L0 判定核 11 项缺陷「先红后绿」基线记录

**实测日期**：2026-11-20
**复跑命令**：`node tests/core-red-fixtures/run-all-red.mjs`（零外部依赖，Node 原生模块直跑）
**基线结果**：**11 / 11 全部稳定复现**（本阶段未改动任何生产代码）

| 编号 | 缺陷项 | 分类 | 修前实测结果 | 修后预期结果 |
|---|---|---|---|---|
| **D01** | `pendingRecheck` 传播引擎缺失 | `code-missing` | `missing`（无 `runner/engine.mjs`） | 存在 `runner/engine.mjs` 且上游改动触发下游 `pendingRecheck` |
| **D02** | `check-reviewpack.mjs:268` 不可读文件误退 1 | `exit-mismatch` | `exit=1` | `exit=3` |
| **D03** | `check-orphans.mjs:105` 写死「孤儿 0/0」文案 | `cosmetic` | `hardcoded 0/0` | 动态计数文案（严禁改动 `:50/:56` 逻辑） |
| **D04** | B1 裁决：`check-orphans` 保持 `.some()` | `policy-lock` | `uses .some()` | 保持 `.some()`，仅随设计包勘误改规格 |
| **D05** | 段位到期硬门 `skill/check-stage.mjs` 缺失 | `code-missing` | `missing` | 超期未进段退 `1`，无 `decisions/` 退 `3` |
| **D06** | `check-decisions.mjs` 漏判已提交记录删除（`D`） | `false-green` | `exit=0`（漏拦） | `exit=1` |
| **D07** | `signedBy` 冒名残余 | `known-residual` | `registered RES-01` | 维持登记于 `docs/残余登记.md` |
| **D08** | `run-criterion.mjs:71` 坏类型 `expect.exitCode:"0"` 误退 3 | `exit-mismatch` | `exit=3` | `exit=2` |
| **D09** | 循环依赖零覆盖（`codegraph-impact` 缺失） | `code-missing` | `missing` | 适配器检出环路退 `1` |
| **D10** | `contract.json` 缺少零依赖 `schema-lite` 校验 | `false-green` | `schema-lite=no, exit=0`（放过） | `schema-lite.mjs` 存在且畸形契约退 `2` |
| **D11** | 脏工作区运行未采集 `worktreeHash` / `isDirty` | `trust-gap` | `exit=0, hasAnchor=false` | `report.json` 记录 `worktreeHash` 与 `isDirty=true` |
