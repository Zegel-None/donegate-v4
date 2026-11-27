# Session Handoff

Created: 2026-11-21 09:35 +08:00
Working dir: `<项目根目录>`（原分支开发机路径已脱敏；任意克隆目录均可直接运行）
Status: in-progress（全部代码与门禁已自检闭环；三件必须人类业主拍板签字的事在下面「Next steps」里）
Branch: `main`（私有母仓与公开仓唯一开发与发布主分支）
Upstream: GitHub 双仓唯一同步主线（私有母仓 `Zegel-None/donegate-v4` `main`、精简公开仓 `Zegel-None/DoneGate` `main`）。

## Goal

这个仓库要做的东西只有一句话：把「这一轮到底做完没有」从人的回忆与 AI 的自述，换成一份冻结的判据加一次真实运行。
`0.4.0` 分支已完成四件事：去文档漂移、把「扩展工坊（`donegate-forge`）」立成第三个技能、把外部工具观测真正接进判定核、修补独立审计检出的证据防伪与门禁缺口并落地六项防 AI 惯犯门禁。剩下的是需要人类业主亲自确认范围、签字与授权发布的部分。

## Where I left off

本轮完成了清理运行痕迹后的全仓独立复核与加固：
1. 修复了 `runner/core/gates.mjs` 缺少 `criteriaHash` 比对的证据防伪洞，补齐了 `G-10` 禁止写方/AI 自签校验、门 `0.3` 真实缺口前三位传入、门 `2.5` 排除 `human` 判据与门 `2.6` 项目级 `spansContracts` 判定；
2. 补齐了本仓十三个契约（共 33 条判据，全部保持 `provisional: true` 待业主签字）的 `正常/边界/异常` 三类输入覆盖、`spansContracts` 与 `breakPatch`，并在 `decisions/` 新增记录写入当前 `INTENT.md` 与 `CONSTRAINTS.md` 哈希；
3. 修正了 `ledger.json` 中未接线 `advisory` 工具的 `actionsChanged: 0` 淘汰记账，补齐了全部适配器负样本夹具的「退出码 + `stderr` 原因」双重断言，新增 `skill/check-ai-habits.mjs` 六项硬门禁与 `skill/verify-install.mjs` 裸机安装验真回执门禁并入自检（现共 30 项全绿）。

**注意（净仓读数口径）**：因 `.donegate/` 运行痕迹不入版本库，任何刚克隆或刚清理过的干净仓库在重跑采证前，`donegate status` 现算读数必然是 **「本轮 33 项：通过 0、未通过 0、未验证 33、过期 0、无法判断 0、不稳定 0」**，`donegate gaps` 为 **46 条**（33 条 `unverified` + 13 条 `orphan-contract`）。

## Decisions made (with rationale)

完整的决策记录在 `decisions/` 里（只许新增，由 `check-decisions.mjs` 守 `INV-13`），核心结论如下：

- **给工具声明加「挂靠」门禁（`check-brick-liveness`）**：防止 `checkedBy` 指向不存在契约时孤儿声明静默全绿。
- **十八个工具按「只接有用的」分层**：接线 7 块硬底线砖（`brick-observations` 8 条判据），其余 11 块显式登记为 `advisory` 且在 `ledger.json` 如实记 `actionsChanged: 0` 接受三批淘汰考核。
- **自举意图五条成功条件 + `functions/` 暂空**：`INV-18` 要求功能来源逐字引用业主原话，未拿到功能原话前留空并如实报 13 条孤儿契约。
- **严守 `G-10` 不代签任何契约**：十三个契约的 `inputClasses`、`spansContracts` 与 `breakPatch` 已全部备妥，但 `provisional: true` 留待人类业主逐条确认范围后亲签。
- **落地 `check-ai-habits.mjs` 六项防惯犯门禁**：专门拦截交接单净仓失真、`--skip-gates` 掩盖正式链路死胡同、跨文档计数漂移、负样本裸查退出码假绿、淘汰台账虚报与旧入口文案分裂。

## Done

**本分支全部改动主索引见 [`docs/变更登记-接手后.md`](docs/变更登记-接手后.md)**（含第十节独立审计修复追加记录），当前盘上核定规模如下：

| 项 | 数值 |
|---|---|
| 技能目录 | 3 个（`donegate`、`donegate-judge`、`donegate-forge`） |
| 本仓契约 | 13 个、共 33 条判据（`runner/` `L0–L5` 六层运行时 · 全仓 `L0–L7` 八层单向无环金字塔，全部 `provisional: true` 未冻结，三类输入与 `breakPatch` 已备齐） |
| 外部工具 | 31 块（硬底线判据接线 7 块 + 预置工作流与默认治理流按需激活、advisory 24 块） |
| 门禁脚本 | 24 个 `skill/check-*.mjs` + 1 个 `skill/verify-install.mjs` + 4 个 `tools/*.mjs` |
| 提交前自检 | **30 项**（`node skill/check-escapes.mjs --self-check` 全绿） |

## In progress

没有半成品代码。净仓状态下 33 条判据处于 `未验证`；待人类业主执行 `contract freeze` 签字锁定后，即可不带 `--skip-gates` 正式跑通 `teeth` → `check` → `verify pack/apply`（换异构模型跑 `/donegate-judge`）→ `contract freeze --signoff`，将判据从 `未验证` 推进到 `算数(A1)` 与契约 `通关`。

## Dead ends (do not retry)

- **不要靠 `--skip-gates` 假装自举验收已闭环**：跳过门 0–2 跑出的绿灯掩盖了缺哈希、缺输入分类与缺 `teeth` 的真实阻断，`H2` 门禁现已强制回归无跳门全链路。
- **不要删除 `.donegate/` 后还在交接单里写「通过 17」**：状态由盘上材料现算（`INV-01`），净仓无证据时必为 `未验证`。
- **不要给未接线的 `advisory` 工具填 `actionsChanged: 1`**：那会让三批硬淘汰制永远不触发，现由 `H5` 门禁直接判红。
- **不要在适配器负样本夹具里只断言 `r.status === 3`**：缺外部二进制时适配器会在版本检查处提前退 3 造成假绿；必须同时断言 `r.stderr` 原因并使用离线版本桩测试解析分支（由 `H4` 门禁守卫）。
- **不要改 linter 配置或加行内豁免来让 biome 变绿**，也不要给 `depcruise` 传 `--no-config`。

## Verification before resuming

在干净克隆或清理 `.donegate/` 后的工作区，按顺序执行以下校验（均无需外网与第三方包）：

```bash
git status --porcelain                                        # 期望输出为空（干净树）
git branch --show-current                                     # 期望 main
node skill/check-escapes.mjs --self-check                     # 期望 30 项全过，末行 RESULT: PASS
node skill/check-escapes.mjs --self-check --project .         # 期望 PASS，并打印项目级漏网与 status 核查通过
node runner/self-test.mjs                                     # 期望 11/11 符合预期
node runner/donegate-fixtures.mjs                             # 期望十二条命令端到端 PASS
node skill/check-declarations.mjs --verify-adapters --offline # 期望 31 套离线必红夹具与 run-stage 反例全过
node runner/donegate.mjs status                               # 净仓期望「本轮 33 项：通过 0、未通过 0、未验证 33」
node runner/donegate.mjs gaps                                 # 净仓期望「共 46 条」（33 条未验证 + 13 条孤儿契约）
node skill/gen-feature-overview.mjs --check                   # 期望 RESULT: PASS
```

Expected: 上面每条命令退出码均为 `0`，且净仓 `status`（33 项未验证）与 `gaps`（46 条）读数完全一致。

## Next steps

1. **业主逐条确认十三个契约的判据范围并签字冻结**：`node runner/donegate.mjs contract freeze <契约id> --by <业主标识>`（提交干净树）。
2. **执行有牙实验与正式采证（无需 `--skip-gates`）**：先对契约内判据执行 `node runner/donegate.mjs teeth <契约id> <判据id>` 并提交 `contract.json`，再执行 `node runner/donegate.mjs check <契约id>`（跑 `brick-observations` 前先跑 `codegraph init && codegraph sync` 与 `npx stryker run` 产出新鲜观测）。
3. **业主补充功能原话并建 `functions/<id>.json`**：参照 `functions/README.md` 清单逐字填入 `source`，消除 13 条孤儿契约。
4. **门 5 异构盲审与最终签收**：运行 `verify pack <契约id>`，换异构模型执行 `/donegate-judge`，再运行 `verify apply` 与 `contract freeze <契约id> --by <业主标识> --signoff --attest "<复述>"`。

## Open questions for the user

- 十三个契约建议先从零外部二进制依赖的 `verdict-core`、`shared-primitives`、`donegate-cli`、`gate-tooling` 开始签字并走完 `teeth` + `check`，确认顺畅后再签依赖本机外部工具的 `brick-observations` 与 `masonry-adapters`，是否按此顺序推进？
- 十三个契约中预拟的 33 处 `breakPatch` 是否直接采纳，还是需要调整某几条的目标行？
- 推送与发版范围：验收后推送双仓唯一主分支 `main` 时，是否同步打 `v0.4.0` 正式发版标签？
