# Session Handoff

Created: 2026-11-28 08:15 -08:00
Working dir: `<项目根目录>`（任意克隆目录均可直接运行）
Status: in-progress（已完成 `DeepSeek-V4.1-Flash-1017` 八批次自举升级、零摸索工具链收口与 `参考/35` `Canvas-Batch 1` 三级产品流底座；后续推进 `Canvas-Batch 2..6`）
Branch: `main`（私有母仓与公开仓唯一开发与发布主分支）
Upstream: GitHub 双仓唯一同步主线（私有母仓 `Zegel-None/donegate-v4` `main`、精简公开仓 `Zegel-None/DoneGate` `main`）。

## Goal

一方面把「这一轮到底做完没有」从人的回忆与 AI 自述换成盘上冻结判据加真实运行证据；另一方面按 `参考/35-面向人类零理解税的产品流画布与机械进度双向源码施工索引.md` 重构完结门人类可视化层（三级产品流语义地图 + L4 五合一防失忆透视抽屉 + 五阶纯机械进度引擎），彻底砍掉人类维护超大型项目 60% 的代码理解税。

## Where I left off

1. 已收官 `DeepSeek-V4.1-Flash-1017` 全部 8 个自举批次与零摸索收尾补丁：落地 `donegate patch-edit --spec <json|->` 多文件 `patches[]` 原子容错替换、`donegate zoom rules` 六大跨文件联动防撞表、读时 `file:line` 验活记忆加载器与胶囊头即用指引；
2. 已在 `参考/35` 补入 §5.4「主图看产品、L4 抽屉挂开源工作流装备槽、二期独立演进 `Forge 2.0`」正交分层设计；
3. 已完成 **`Canvas-Batch 1`**：新增 `runner/shared/product-flow-schema.mjs`（强制 `MAX_PRODUCT_FLOW_DEPTH = 3`、禁套娃重名、强制 L2 唯一入口 `initialStepId`、禁 L1 环路），支持契约 `"role": "infra"` 底座分流（`shared-primitives`、`shared-deps-pool`），并凭业主逐字原话落盘完结门自身 6 大 L1 产品价值阶段（`functions/f01..f06.json`），将全仓孤儿契约从 13 条清零至 **0 条**。

**注意（净仓读数口径）**：在未携带 `.donegate/` 本地运行目录（且 `Canvas-Batch 2` 版本化封签账本尚未落地前）的净仓中，`donegate status` 现算读数必然是 **「本轮 33 项：通过 0、未通过 0、未验证 33、过期 0、无法判断 0、不稳定 0」**，`donegate gaps` 为 **33 条**（33 条 `unverified` + 0 条 `orphan-contract`）。

## Decisions made (with rationale)

完整的决策记录在 `decisions/` 里（只许新增，由 `check-decisions.mjs` 守 `INV-13`）：
- **主图看产品、代码 `import` 图退居后台反射层**：人类视图只展示 L1→L2→L3 三级产品业务流，拒绝第 4 层套娃图，底层技术底座标 `role: "infra"` 归入底部托盘。
- **开源工具工作流退入卡片装备槽**：保留全部 33 个薄适配器与 `wb-jit-workflow.mjs`，挂载于 L2/L3 卡片与 L4 抽屉，二期再独立建设自动去壳炼砖 `Forge 2.0`。
- **把隐形门禁规则显性化进 `AGENTS.md` 与 `zoom rules`**：让新会话 AI 第一秒掌握 `patch-edit --spec -` 与六条跨文件同步铁律，消除翻源码摸索耗时。

## Done

| 项 | 数值 |
|---|---|
| 技能目录 | 3 个（`donegate`、`donegate-judge`、`donegate-forge`） |
| 本仓契约 | 13 个、共 33 条判据（11 个产品功能契约挂载于 `functions/f01..f06.json` + 2 个 `role: "infra"` 底座契约，孤儿契约 0 条） |
| 外部工具 | 33 块（硬底线判据接线 7 块 + 预置工作流与默认治理流按需激活、advisory 26 块） |
| 提交前自检 | **30 项**（`node skill/check-escapes.mjs --self-check` 全绿） |

## In progress

正按 `参考/35` 推进画布与机械进度重构：`Canvas-Batch 1` 已完成闭环，下一步进入 `Canvas-Batch 2`（统一五阶机械进度引擎 `mechanical-progress.mjs` 与可版本化封签账本 `attestations/manifest.json`，终结四脑进度分裂与 `90%` 封顶魔数）。

## Dead ends (do not retry)

- **不要往产品主画布直接倾倒 `scan-graph.mjs` 的 `import` 边**（那会把被引用最多的工具目录画成产品终点）。
- **不要删除 `.donegate/` 后在交接单里伪造净仓通过数**（须与 `H1` 净仓实算严格一致）。
- **不要绕过 `patch-edit --spec -` 用未转义长命令参数硬塞含反斜杠的多行补丁**。

## Verification before resuming

```bash
git status --porcelain                                        # 期望输出为空（干净树）
git branch --show-current                                     # 期望 main
node skill/check-escapes.mjs --self-check                     # 期望 30 项全过，末行 RESULT: PASS
node skill/check-escapes.mjs --self-check --project .         # 期望 PASS，并打印项目级漏网与 status 核查通过
node skill/check-orphans.mjs --root .                         # 期望 PASS 四行全过（孤儿 0/0）
node runner/donegate.mjs status --tree --flow                 # 净仓期望「本轮 33 项：通过 0、未通过 0、未验证 33」且渲染 6 阶段产品流
node runner/donegate.mjs gaps                                 # 净仓期望「共 33 条」（33 条未验证 + 0 条孤儿契约）
node skill/gen-feature-overview.mjs --check                   # 期望 RESULT: PASS
```

## Next steps

1. **执行 `Canvas-Batch 2`**：落地 `runner/core/mechanical-progress.mjs`（`0/15/30/70/85/100%` 五阶证据阶梯 + 保分母向下取整汇总）与 `attestations/manifest.json`，废除 `dashboard.mjs` `90%` 封顶魔数。
2. **执行 `Canvas-Batch 3..4`**：落地 Murphy 四态反射映射器、跨深度防套娃重名、退役 `wb-snap-rulers.mjs` / `wb-inline-rename.mjs` 并升级确定性自动排版与每平面视口记忆。
3. **执行 `Canvas-Batch 5..6`**：落地右侧 L4 五合一防失忆透视抽屉（含开源工作流装备槽）、30 秒业务故事线走读播放器与双视口真机验收。
