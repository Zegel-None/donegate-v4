/**
 * dependency-cruiser 配置 —— 本仓的模块边界规则（2026-11-20 立）
 *
 * 为什么现在才有：此前从没入库过配置文件，depcruise 巡航到 0 个模块（空跑），
 * 适配器按「防空跑假绿」正确退 3，所以这个工具一直只能是 advisory。
 * 立这份配置的目的不是「让工具跑起来」，而是把本仓**已经成立的三条架构纪律**写成机器可判的规则：
 *
 *   ① 不许有循环依赖（与 codegraph 的环检测互为独立实现，双保险）。
 *   ② 适配器层必须薄：skill/adapters/ 只许用 node 内置模块，**不许 import 判定核或门禁脚本**
 *      （adr/002：适配器只产声明不产状态，它一旦能读到判定核，就有了越权的通道）。
 *   ③ 判定核不许反向依赖适配器层的具体适配器：runner/ 不许 import skill/adapters/
 *      （核只消费声明文件，不认具体工具——否则加一个工具就要改核）。
 *
 * 三条都是「本来就这么写」的事实，不是新加的约束；写下来是为了防止以后有人无意破掉。
 */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: '循环依赖让影响面计算不可信，也让改动互相拖死',
      from: {},
      to: { circular: true }
    },
    {
      name: 'mortar-must-stay-thin',
      severity: 'error',
      comment: '适配器层（skill/adapters/）只许用 node 内置模块与自身目录内的相对引用，不许 import 判定核、门禁脚本或任何 npm 依赖（adr/002）',
      from: { path: '^skill/adapters/' },
      to: { pathNot: '^skill/adapters/', dependencyTypesNot: ['core'] }
    },
    {
      name: 'core-must-not-know-bricks',
      severity: 'error',
      comment: '判定核不许直接 import 具体适配器：核只消费 .donegate/adapters/ 下的声明文件',
      from: { path: '^runner/' },
      to: { path: '^skill/adapters/' }
    },
    {
      name: 'core-must-not-import-pilot-tools',
      severity: 'error',
      comment: '判定核不许依赖试点评分器（历史管理件，随时可删，不许变成运行时依赖）',
      from: { path: '^runner/' },
      to: { path: '^skill/pilot-' }
    }
  ],
  options: {
    doNotFollow: { path: '(^|/)(node_modules|\\.git|\\.donegate|reports|coverage|\\.stryker-tmp)(/|$)' },
    exclude: { path: '(^|/)(node_modules|\\.git|\\.donegate|reports|coverage|\\.stryker-tmp)(/|$)' },
    tsPreCompilationDeps: false,
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require'] },
    reporterOptions: { dot: { collapsePattern: 'node_modules/[^/]+' } }
  }
};
