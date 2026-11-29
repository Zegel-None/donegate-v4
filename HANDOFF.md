# Session Handoff

Created: 2026-11-28 18:15 -08:00
Working dir: `<项目根目录>`（任意克隆目录均可直接运行）
Status: complete（已全量收官 `DeepSeek-V4.1-Flash-1017` 八批次自举工具链、零摸索收尾闭环与 `参考/35` `Canvas-Batch 1..6` 面向人类零理解税产品流画布及五阶纯机械进度重构）
Branch: `main`（私有母仓与公开仓唯一开发与发布主分支）
Upstream: GitHub 双仓唯一同步主线（私有母仓 `Zegel-None/donegate-v4` `main`、精简公开仓 `Zegel-None/DoneGate` `main`）。

## Goal

一方面把「这一轮到底做完没有」从人的回忆与 AI 自述换成盘上冻结判据加真实运行证据；另一方面按 `参考/35-面向人类零理解税的产品流画布与机械进度双向源码施工索引.md` 全面完成完结门人类可视化层重构（三级产品流语义地图 + `L4` 五合一防失忆透视抽屉 + 五阶纯机械进度引擎 + `CodeTour` 故事线走读与变更波及图层），彻底消除人类维护超大型项目 60% 的代码理解税。

## Where I left off

1. **`DeepSeek-V4.1-Flash-1017` 八批次自举与零摸索闭环**：已落地 `donegate patch-edit --spec <json|->` 多文件原子容错替换、`donegate zoom rules` 跨文件联动防撞表与胶囊头即用指引；
2. **`Canvas-Batch 1..3`（数据契约、五阶机械进度与 Murphy 四态反射装配）**：已落地 `product-flow-schema.mjs`（`MAX_PRODUCT_FLOW_DEPTH = 3`、`role: "infra"` 底座分流、`functions/f01..f06.json` 零孤儿覆盖）、`mechanical-progress.mjs` + `attestations/manifest.json`（消灭四脑分裂与 `90%` 封顶 Bug，四端一致 `100% SEALED` 且改 1 字节秒降 `30% STALE`）、`reflexion-mapper.mjs`（Murphy 四态反射对账 + `Infra Tray` 底座托盘 + 跨深度共享 `usedTitles` 根治套娃重名）；
3. **`Canvas-Batch 4..6`（主干拉直排版、视口记忆、`L4` 五合一防失忆抽屉与故事线走读收官）**：已落地 Brandes-Köpf 线性主干水平拉直、每平面独立视口记忆栈、左右幽灵上下游一键切换锚点、受控节点禁伪原地改名、`xray-anchor-resolver.mjs` 四级自愈源码锚点与 ADR `Supersede` 防失忆索引、`wb-xray-drawer.mjs` 五合一透视抽屉（挂载开源工作流装备槽）以及 `wb-story-player.mjs` 30 秒故事线走读播放器与 `🌊 变更波及` 下游推演图层，通过 `1280x800` 与 `390x844` 双视口真机零溢出验收。

## Decisions made (with rationale)

完整的决策记录在 `decisions/` 里（只许新增，由 `check-decisions.mjs` 守 `INV-13`）：
- **主图只画三层客户价值流、静态 `import` 退居 Murphy 后台反射与底座托盘**（ADR `2026-11-28-05` / `07`）。
- **五阶纯机械进度阶梯 + 可版本化物料指纹账本 `attestations/manifest.json` 终结四脑分裂**（ADR `2026-11-28-06`）。
- **线性主干拉直排版、每平面独立视口记忆栈与幽灵上下游锚点消除下钻迷航**（ADR `2026-11-28-08`）。
- **右侧非遮挡 `L4` 五合一防失忆透视抽屉挂载开源工作流装备槽与四级自愈代码切片**（ADR `2026-11-28-09`）。
- **`CodeTour` 30 秒故事线走读播放器与产品级下游变更波及图层收官**（ADR `2026-11-28-10`）。

## Done

| 项 | 数值 |
|---|---|
| 技能目录 | 3 个（`donegate`、`donegate-judge`、`donegate-forge`） |
| 本仓契约 | 12 个、共 34 条判据（10 个产品功能契约挂载于 `functions/f01..f06.json` + 2 个 `role: "infra"` 底座契约，孤儿契约 0 条） |
| 外部工具 | 33 块（硬底线判据接线 7 块 + 预置工作流与默认治理流按需激活、advisory 26 块） |
| 提交前自检 | **30 项**（`node skill/check-escapes.mjs --self-check --project .` 全绿 + 全仓 Vitest 全绿） |

## Dead ends (do not retry)

- **不要往产品主画布直接倾倒 `scan-graph.mjs` 的 `import` 边**（那会把被引用最多的工具目录画成产品终点）。
- **不要删除 `.donegate/` 后在交接单里伪造净仓通过数**（须与 `H1` 净仓实算严格一致）。
- **不要在修改 `runner/` 或 `skill/` 受辖源码后漏调 `writeAttestationManifest` 更新 `attestations/manifest.json`**（否则物料指纹门禁会如实把进度降回 `30% STALE`）。

## Verification before resuming

```bash
git status --porcelain                                        # 期望输出为空（干净树）
git branch --show-current                                     # 期望 main
node skill/check-escapes.mjs --self-check                     # 期望 30 项全过，末行 RESULT: PASS
node skill/check-escapes.mjs --self-check --project .         # 期望 PASS，并打印项目级漏网与 status 核查通过
node skill/check-orphans.mjs --root .                         # 期望 PASS 四行全过（孤儿 0/0）
node runner/donegate.mjs status --tree --flow                 # 净仓期望「本轮 34 项：通过 0、未通过 0、未验证 34」且渲染 6 阶段产品流 100% SEALED
node runner/donegate.mjs gaps                                 # 净仓期望「共 34 条」（34 条未验证 + 0 条孤儿契约）
node skill/gen-feature-overview.mjs --check                   # 期望 RESULT: PASS
```

## Next steps

1. **GitHub 远端同步**：在本机使用最新导出的 `donegate-github-sync-2026-11-28.zip` 双击 `sync-to-github.cmd` 将私有母仓 `donegate-v4` 与精简公开仓 `DoneGate` 的 `Canvas-Batch 1..6` 提交推送至远端 `main`。
2. **二期独立规划（`Forge 2.0`）**：按 `参考/35` §5.4 规划，在独立模块推进开源仓库自动去壳炼砖（`repo -> CLI bridge -> Adapter v1.1 + 三组必红夹具`），直接汇入既有 `wb-jit-workflow.mjs` 装备槽生态。
