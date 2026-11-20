# V4 开工与盲判 Handoff 提示词（接收 Agent 直读入口）

**用途**：本文件收录 V4 前期准备完成后，交给不同角色（本机 Lead / 开发执行 Agent / 独立盲判 Agent）的完整指令。解压覆盖包到 `DSH-ZegelUI V4` 后，可直接让接收 Agent 读取本文件按对应章节开工。

---

## 一、Lead 本地合入、签批与推送（本机执行）

1. 确认 `.gitignore` 包含 `.node-contract/adapters/`。
2. 审阅 `skill/02-统一规范.md` §五 末尾两条新增的 V4 架构规则（砂浆适配器协议 v1、证据树哈希与仓库自包含），确认无误后将 `待签` 改为 `✓`。
3. 在仓库根目录执行以下验证并推送：

```powershell
cd 'D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V4'
node tools/check-package.mjs; node tools/verify-spec.mjs; node tools/check-rot.mjs
node skill/check-cards.mjs; node skill/check-plan.mjs; node skill/check-dist-doc.mjs
node tests/core-red-fixtures/run-all-red.mjs
npx vitest run
npx stryker run
git status
git add -A
git commit -m "chore(v4): complete upfront architecture prep, mortar protocol v1, and 11 red baseline fixtures"
git push origin main
```

---

## 二、V4 正式开工提示词（发给本地开发执行 Agent）

```text
【目标仓库】D:\Agent-Studio\DSH-Workspace\DSH-ZegelUI V4（严禁读写 V2/V3 同名目录，所有命令在 V4 根目录用 `node` 直跑，禁止经 pnpm 包装）。
【必读入口（按顺序）】
1. `docs/plans/V4-开发前规划-v4.md`（唯一开工规划，已取代 GEM-v3）
2. `skill/17-砂浆适配器协议.md`（所有外部砖头接入的唯一契约）
3. `tests/core-red-fixtures/BASELINE.md`（11 项 L0 判定核缺陷的修前红基线）
4. `docs/plans/adapter-stryker.md` 与 `docs/plans/adapter-codegraph.md`（首批双硬砖接口单）

【执行顺序（严格先核后砖，不许跳步）】
阶段 A · 修齐 L0 零依赖判定核：
- 逐项修复 `docs/plans/V4-开发前规划-v4.md` §二 中除已知残余（D07）与策略锁（D04）外的全部判定核缺陷：
  1. 新建 `runner/engine.mjs` 实现 `pendingRecheck` 依赖传播，并统一 `skill/hash.mjs` 的 `materialFingerprint` 归一化口径（D01）。
  2. 修 `skill/check-reviewpack.mjs:268` 不可读文件退 3（D02）；清理 `skill/check-orphans.mjs:105` 硬编码文案但严禁改动 `:50/:56` 的 `.some()` 逻辑（D03/D04）。
  3. 新建零依赖 `skill/check-stage.mjs`（超期未进段退 1，无 `decisions/` 退 3，不动 `tools/`）（D05）。
  4. 修 `skill/check-decisions.mjs` 补齐已提交记录删除（`D`）拦截（D06）。
  5. 修 `runner/run-criterion.mjs`：坏类型 `expect.exitCode` 强制退 2（D08）；`start.json`/`report.json` 增加 `worktreeHash`（`git write-tree`）与 `isDirty` 采集，脏工作区禁进门 4（D11）。
  6. 新建零依赖 `skill/schema-lite.mjs`（≤80 行，严禁引入 `ajv`），畸形 `contract.json` 退 2（D10）。
- 每修完一项，立刻复跑 `node tests/core-red-fixtures/run-all-red.mjs` 与全部 12 项既有自检脚本，在 `skill/08-试点读数.md` 记修前/修后退出码。

阶段 B · 接入首批两块硬砖（阶段 A 全绿后再动）：
1. 按 `docs/plans/adapter-stryker.md` 实现 `skill/adapters/stryker-teeth.mjs`（90–130 行）+ 3 组必红夹具（映射改反必红 / 上游缺失退 3 / JSON 截断退 3）。
2. 按 `docs/plans/adapter-codegraph.md` 实现 `skill/adapters/codegraph-impact.mjs` + 3 组必红夹具，接通 `codegraph` 变更影响面 → `runner/engine.mjs` → 受影响契约与业务场景清单，并补齐循环依赖声明（D09）。
3. 建立 `adapters.registry.json` 与 `ledger.json` / `batches.jsonl`，严禁在此阶段顺手接入 `spec-kit` / `OpenSpec` / `agent-os` 等已冻结的二期砖头。

【硬红线】不动 `设计/adr/` 正文，不动 `tools/`，不 patch `node_modules`，`skill/` 十二条必跑判据保持零第三方依赖。
```

---

## 三、第三方独立盲判提示词（发给另一厂商的全新会话）

```text
【角色与隔离规则】你是独立评审者，负责对 DSH-ZegelUI V4 的 22 条历史缺陷做第三方盲判。
【仅允许读取的文件】
1. `证据/盲判操作单.md`
2. `证据/审查记录/2026-11-15-基线审查.md`
3. `设计/02-规格.md`（六道门规则正文，但**严禁阅读** L1386–L1405 的历史回放自评段）
【严禁读取】`设计/07-结论.md`、`证据/22-缺陷回放对照台账.jsonl` 中的 `authorVerdict` 与 `claimingGate` 字段。

【任务】
1. 对 `2026-11-15-基线审查.md` 中的全部 22 条编号缺陷（`baseline-C-01` 至 `baseline-X-03`），按 `证据/盲判操作单.md` 的 JSONL 格式逐条输出独立判定（`拦得住` / `拦不住` / `无法判断`），选 `拦得住` 时必须精确给出 `02-规格.md` 的门禁条号。
2. 特别对 `P-01`、`P-03`、`P-06`、`P-07` 四条给出独立仲裁依据（核查 `07-结论.md` 与 `02-规格.md` L1396 的历史口径分歧）。
3. 落盘至 `证据/盲判结果-<你的模型名>.jsonl` 后，再与 `证据/22-缺陷回放对照台账.jsonl` 比对计算一致率（合格线 ≥ 80%）。
```
