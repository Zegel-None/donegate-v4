# functions/ · 完结门三级产品价值流定义（L1 价值阶段 → L2 特性子流 → L3 状态与决策门）

本目录存放面向人类产品视角的业务功能声明（严守 `INV-18`：每份 `functions/<id>.json` 的 `source` 均逐字摘录业主原话，绝不使用 AI 脑补转述词；文件名严格等于顶层 `id`）。

## 一、三层产品图硬边界与底座契约分流规则

1. **视觉层级硬封顶 3 级（`MAX_PRODUCT_FLOW_DEPTH = 3`）**：
   - **L1 产品全景价值阶段**（顶层 `functions/<id>.json`）：由 `order` 与 `after[]` 构成严格有向无环（DAG）客户价值主链路，不混入 `import` 代码依赖线。
   - **L2 特性交互子流**（`subflows[]`）：每个非空复合子流必须显式声明 `initialStepId` 唯一入口、可选 `workflowSlot`（挂载开源工具工作流装备胶囊）与 `ioExample`（真实输入输出载荷样例），且标题严禁与父级重名。
   - **L3 状态与门禁决策逻辑**（`steps[]`）：仅允许 `step | store | guard` 三种语义节点；严禁在 L3 下继续嵌套第 4 层子图（第 4 层代码与 ADR 细节统一由画布右侧 L4 五合一透视抽屉承载）。
2. **底座支撑契约免孤儿分流（`role: "infra"`）**：
   - 全仓共 **12** 个活跃交付契约：其中 **10** 个产品功能契约挂载于下方 6 个 L1 产品阶段，**2** 个跨全局纯技术底座契约（`shared-primitives`、`shared-deps-pool`）显式标记 `"role": "infra"`，归入画布底部「底座支撑仓（Infra Tray）」，全仓孤儿契约 **0** 条、孤儿功能 **0** 条。

## 二、完结门自举 6 大 L1 产品价值阶段映射表

| 阶段序号 | 功能文件 ID | L1 产品阶段标题 | 绑定产品契约（共 10 个） | 内含 L2 子流数 |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `f01-product-blueprint` | 立项与产品蓝图定界 | `verdict-core`、`gate-tooling`、`governance-autopilot` | 2 |
| 2 | `f02-brick-forge-and-adapters` | 开源工具去壳与插件装配 | `masonry-adapters`、`brick-observations` | 2 |
| 3 | `f03-autopilot-and-cockpit` | 变焦驾驶舱与受控派工编排 | `donegate-cli`、`governance-autopilot`、`dsh-host-plugin` | 3 |
| 4 | `f04-verdict-and-gates` | 无头判定核与全仓防伪门禁 | `verdict-core`、`gate-tooling` | 2 |
| 5 | `f05-human-product-canvas` | 人类零理解税三级产品画布 | `atlas-canvas`、`atlas-workbench` | 2 |
| 6 | `f06-sealed-release-delivery` | 数字对齐与技能分发交付 | `publish-tooling` | 2 |
| 底座托盘 | `role: "infra"` | 跨全局零业务流向支撑底座 | `shared-primitives`、`shared-deps-pool` | — |
