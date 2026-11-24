// 功能总览生成器：从盘上结构化能力产物生成 `docs/功能总览.md`，并提供 --check / --sync 防止能力漂移。
//
// 设计改进：只枚举稳定结构化能力（技能、参考卡数、命令、契约、工具、门禁、台账、公共模块导出接口），
// 彻底剔除单文件物理行数等易变指标，使内部代码重构或展开多行时零连坐、多分支合并零伪冲突。
//
// 用法：
//   node skill/gen-feature-overview.mjs                 生成/覆盖 docs/功能总览.md
//   node skill/gen-feature-overview.mjs --check         只核对结构能力是否一致，不一致退 1
//   node skill/gen-feature-overview.mjs --check --sync  不一致时自动重写对齐并退 0
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonStrict } from './io.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const rootIdx = process.argv.indexOf('--root');
const ROOT = rootIdx >= 0 && process.argv[rootIdx + 1] ? resolve(process.argv[rootIdx + 1]) : resolve(HERE, '..');
const OUT = join(ROOT, 'docs', '功能总览.md');
const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const SYNC = argv.includes('--sync');

const listFiles = (dir, filter) => {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && filter(e.name))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
};

function collectSkills(rootDir) {
  const skills = [];
  for (const e of readdirSync(rootDir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const p = join(rootDir, e.name, 'SKILL.md');
    if (!existsSync(p)) continue;
    const t = readFileSync(p, 'utf8');
    const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    const fm = m ? m[1] : '';
    const nameMatch = fm.match(/^name:\s*(.+)$/m);
    const name = nameMatch ? nameMatch[1].trim() : e.name;
    const after = fm.split(/^description:\s*[>|]-?\s*$/m)[1] || '';
    const firstLine = after.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '（description 未用块标量）';
    const refCards = listFiles(join(rootDir, e.name, 'references'), (n) => n.endsWith('.md')).length;
    skills.push({ dir: e.name, name, firstLine, refCards });
  }
  return skills.sort((a, b) => a.dir.localeCompare(b.dir));
}

function collectCliCommands(rootDir) {
  const cliPath = join(rootDir, 'runner', 'donegate.mjs');
  if (!existsSync(cliPath)) {
    console.error('读不出 runner/donegate.mjs');
    process.exit(3);
  }
  const cli = readFileSync(cliPath, 'utf8');
  const helpMatch = cli.match(/const HELP_TEXT = \[([\s\S]*?)\]\.join\('\\n'\)/);
  const helpBlock = helpMatch ? helpMatch[1] : '';
  const commands = [];
  for (const line of helpBlock.split(/\r?\n/)) {
    const m = line.match(/^\s*'\s{2}(.+?)(?:\s{2,}(.*?))?',?\s*$/);
    if (!m) continue;
    const cmd = m[1].trim();
    if (!cmd || cmd === 'help') continue;
    commands.push({ cmd, desc: (m[2] || '').trim() });
  }
  return commands;
}

function collectContracts(rootDir) {
  const contractDir = join(rootDir, 'contracts');
  const contracts = [];
  if (!existsSync(contractDir)) return contracts;
  for (const e of readdirSync(contractDir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const r = readJsonStrict(join(contractDir, e.name, 'contract.json'));
    if (!r.ok || !r.value) {
      console.error('契约读不出：' + e.name);
      process.exit(2);
    }
    contracts.push({
      id: r.value.id,
      title: r.value.title || '',
      obligations: Array.isArray(r.value.obligations) ? r.value.obligations.length : 0,
      provisional: r.value.provisional === true
    });
  }
  return contracts.sort((a, b) => a.id.localeCompare(b.id));
}

function collectBricks(rootDir) {
  const regRes = readJsonStrict(join(rootDir, 'adapters.registry.json'));
  if (!regRes.ok) {
    console.error('adapters.registry.json 读不出');
    process.exit(3);
  }
  const adapters = (regRes.value.adapters || []).slice().sort((a, b) => String(a.tool).localeCompare(String(b.tool)));
  return adapters.map((a) => {
    const c = readJsonStrict(join(rootDir, 'bricks', a.tool, 'capabilities.json'));
    const caps = c.ok && c.value ? c.value : null;
    const obsList = caps && Array.isArray(caps.observables) ? caps.observables : [];
    return {
      tool: a.tool,
      role: a.role,
      stage: a.stage,
      observables: obsList.length,
      wired: obsList.filter((o) => o.wired === true).length,
      state: caps && caps.disposition ? caps.disposition.state : '（缺能力清单）',
      requiresProject: caps && Array.isArray(caps.requiresProject) ? caps.requiresProject : []
    };
  });
}

function countNonEmptyJsonl(filePath) {
  try {
    return readFileSync(filePath, 'utf8').split(/\r?\n/).filter((l) => l.trim()).length;
  } catch {
    return 0;
  }
}

function countSelfCheckSuites(rootDir) {
  const t = readFileSync(join(rootDir, 'skill', 'check-escapes.mjs'), 'utf8');
  const blockMatch = t.match(/const suites = \[([\s\S]*?)\n  \];/) || t.match(/const suites = \[([\s\S]*?)\];/);
  if (!blockMatch) return '?';
  return (blockMatch[1].match(/^\s*\['/gm) || []).length;
}

function extractExports(rootDir, relFile) {
  const full = join(rootDir, relFile);
  if (!existsSync(full)) return [];
  const src = readFileSync(full, 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/^export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)/gm)) names.add(m[1] + '()');
  for (const m of src.matchAll(/^export\s+(?:const|let)\s+([A-Za-z0-9_$]+)/gm)) names.add(m[1]);
  return [...names];
}

const SHARED_LIBS = [
  ['skill/adapters/_shared.mjs', '适配器公共底座：9 步协议流、脏树/禁词/越权传参/哈希落盘（具体适配器必调，禁直引 crypto/child_process）'],
  ['skill/hash.mjs', 'SHA-256、契约冻结哈希与材料集归一化指纹（全仓禁重复手写 createHash）'],
  ['skill/io.mjs', '严格 UTF-8（自动剥 BOM）JSON 与文本安全读取'],
  ['skill/fs-walk.mjs', '跨平台受控目录递归遍历与扩展名过滤'],
  ['skill/assert.mjs', '零依赖自检与夹具计数器断言原语'],
  ['skill/schema-lite.mjs', '零依赖契约与 JSON 对象结构校验'],
  ['runner/atlas/humanize.mjs', '全景沙盘大白话翻译器与一键发给 AI 自然语言指令生成器']
];

export function buildFeatureOverviewMarkdown(rootDir = ROOT) {
  const skills = collectSkills(rootDir);
  const commands = collectCliCommands(rootDir);
  const cardDir = join(rootDir, 'donegate', 'references');
  const allCards = listFiles(cardDir, (n) => n.endsWith('.md'));
  const gateCards = allCards.filter((n) => /^门\d/.test(n));
  const templates = allCards.filter((n) => n.startsWith('模板-'));
  const otherCards = allCards.filter((n) => !/^门\d/.test(n) && !n.startsWith('模板-'));
  const contracts = collectContracts(rootDir);
  const bricks = collectBricks(rootDir);
  const gateScripts = listFiles(join(rootDir, 'skill'), (n) => /^(?:check-|lint-edit|preflight-subagent|verify-install\.mjs$).*\.mjs$/.test(n) && !n.endsWith('-probes.mjs'));
  const toolScripts = listFiles(join(rootDir, 'tools'), (n) => n.endsWith('.mjs'));
  const ledgerRes = readJsonStrict(join(rootDir, 'ledger.json'));
  const wiringRes = readJsonStrict(join(rootDir, 'skill', 'wiring-baseline.json'));
  const decisions = listFiles(join(rootDir, 'decisions'), (n) => n.endsWith('.md'));
  const pawns = {
    bricks: ledgerRes.ok && Array.isArray(ledgerRes.value.bricks) ? ledgerRes.value.bricks.length : 0,
    pending: wiringRes.ok && Array.isArray(wiringRes.value.pending) ? wiringRes.value.pending.length : 0,
    advisory: wiringRes.ok && Array.isArray(wiringRes.value.advisory) ? wiringRes.value.advisory.length : 0,
    escapes: countNonEmptyJsonl(join(rootDir, 'escapes.jsonl')),
    batches: countNonEmptyJsonl(join(rootDir, 'batches.jsonl'))
  };
  const selfCheckItems = countSelfCheckSuites(rootDir);
  const sharedRows = SHARED_LIBS.map(([relFile, roleDesc]) => {
    const exports = extractExports(rootDir, relFile);
    return { relFile, exportCount: `${exports.length} 项`, exports, roleDesc };
  });

  const L = [
    '# 功能总览（自动生成，不要手改）',
    '',
    '> 本文件由 `node skill/gen-feature-overview.mjs` 从盘上结构化能力产物生成。**手改会在下一次 `--check` 时判红**；',
    '> 加技能、加命令、加操作卡、加契约、加工具、加门禁或改公共导出接口后，重跑一次生成即可（纯内部代码重构与格式化不影响本表）。',
    '> 本文只列「有什么」，不列状态读数——状态每轮都在变，请跑 `node runner/donegate.mjs status`。',
    '',
    '## 一、对外能力：三个技能',
    '',
    '| 技能目录 | 名字 | 它负责什么（frontmatter 首句） | 配套参考卡 |',
    '|---|---|---|---|',
    ...skills.map((s) => `| \`${s.dir}/\` | \`${s.name}\` | ${s.firstLine} | ${s.refCards} 张 |`),
    '',
    '## 二、十二条命令',
    '',
    '十二条是设计里刻意压住的数；`contract freeze` 有「实现前冻结」与「实现后签收」两种用法，所以下表共 13 行。',
    '',
    '| 命令 | 用途 |',
    '|---|---|',
    ...commands.map((c) => `| \`${c.cmd}\` | ${c.desc || '（帮助文本未写用途）'} |`),
    '',
    '## 三、操作卡与门',
    '',
    `- 门卡 **${gateCards.length}** 张：${gateCards.map((n) => '`' + n.replace('.md', '') + '`').join('、')}`,
    `- 模板 **${templates.length}** 张：${templates.map((n) => '`' + n.replace('.md', '').replace('模板-', '') + '`').join('、')}`,
    `- 其余卡片 **${otherCards.length}** 张：${otherCards.map((n) => '`' + n.replace('.md', '') + '`').join('、')}`,
    `- 操作卡合计 **${allCards.length}** 张，位置在 \`donegate/references/\``,
    '',
    '## 四、契约（判据的载体）',
    '',
    '| 契约 | 标题 | 判据条数 | 状态 |',
    '|---|---|---|---|',
    ...contracts.map((c) => `| \`${c.id}\` | ${c.title} | ${c.obligations} | ${c.provisional ? 'provisional（未冻结）' : '已冻结'} |`),
    '',
    '## 五、外部工具（适配器层接入的工具）',
    '',
    `共 **${bricks.length}** 块；下表「观测」指能力清单里登记的可观测量数，「接线」指其中已接成判据的数量。`,
    '',
    '| 工具 | 角色 | 阶段 | 观测 | 接线 | 处置 | 需要的项目条件 |',
    '|---|---|---|---|---|---|---|',
    ...bricks.map((b) => `| \`${b.tool}\` | ${b.role} | ${b.stage} | ${b.observables} | ${b.wired} | ${b.state} | ${b.requiresProject.length ? b.requiresProject.join('、') : '—'} |`),
    '',
    '## 六、门禁与结构自检',
    '',
    `- 提交前自检套件：**${selfCheckItems}** 项（入口 \`node skill/check-escapes.mjs --self-check\`）`,
    `- 门禁与自检脚本 **${gateScripts.length}** 个：${gateScripts.map((n) => '`' + n.replace('.mjs', '') + '`').join('、')}`,
    `- 设计档案自检 **${toolScripts.length}** 个（\`tools/\`，发布物）：${toolScripts.map((n) => '`' + n.replace('.mjs', '') + '`').join('、')}`,
    '',
    '## 七、台账与基线',
    '',
    '| 台账 | 条数 | 它回答什么问题 |',
    '|---|---|---|',
    `| \`adapters.registry.json\` | ${bricks.length} 个工具 | 每个工具的阶段、角色、替哪条判据作证、盲区 |`,
    `| \`ledger.json\` | ${pawns.bricks} 条 | 工具何时入网、是否连续三批没改变动作 |`,
    `| \`batches.jsonl\` | ${pawns.batches} 批 | 每次扩容的批次摘要 |`,
    `| \`bricks/<tool>/capabilities.json\` | ${bricks.filter((b) => b.observables > 0).length} 份 | 每个工具能观测什么、我们接了哪些、为什么不接另外那些 |`,
    `| \`skill/wiring-baseline.json\` | 欠账 ${pawns.pending} 条 / advisory ${pawns.advisory} 条 | 哪些声明还没接线、哪些决定不接（附理由） |`,
    `| \`escapes.jsonl\` | ${pawns.escapes} 条 | 全绿之后仍漏掉的 bug 与其根因门禁 |`,
    `| \`decisions/\` | ${decisions.length} 份 | 运行期决策：为什么这么定、什么条件下翻案 |`,
    '',
    '## 八、公共组件与原语速查表（禁止业务层重复手搓）',
    '',
    '写新适配器、门禁或子模块前**先查下表**；新建适配器直接运行脚手架 `node skill/new-adapter.mjs <tool> --stage <N>`（自动接入 `_shared.mjs`）。`M6` 与 `C6` 门禁在提交前与自检时机械拦截绕过公共库的手搓写法。',
    '',
    '| 公共模块 | 导出规模 | 自动提取的导出接口 | 职责与防手搓红线 |',
    '|---|---|---|---|',
    ...sharedRows.map((sr) => `| \`${sr.relFile}\` | ${sr.exportCount} | ${sr.exports.map((e) => '`' + e + '`').join('、')} | ${sr.roleDesc} |`),
    '| `skill/new-adapter.mjs` | CLI 入口 | CLI 脚手架（`--self-test`） | 一键生成 ≤45 行薄适配器模板，零直引底层模块 |',
    '',
    '## 九、怎么用这一页',
    '',
    '1. **想知道项目有什么功能**：读第一、二、三节；要细节顺着路径点进去。',
    '2. **想知道某个工具够不够格**：读第五节与 `bricks/<tool>/capabilities.json`。',
    '3. **想写新适配器或新门禁脚本**：先查第八节公共原语表或跑 `node skill/new-adapter.mjs <tool>`，严禁重复手搓协议样板或哈希函数。',
    '4. **想知道哪些事还没做完**：跑 `node runner/donegate.mjs gaps`，不要看这一页（这一页不记状态）。',
    '5. **加了结构化能力之后**：重跑本生成器；忘记重跑时 `--self-check` 会红。',
    ''
  ];
  return {
    markdown: L.join('\n'),
    counts: { skills: skills.length, commands: commands.length, cards: allCards.length, contracts: contracts.length, bricks: bricks.length, gates: gateScripts.length, decisions: decisions.length }
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (CHECK && !existsSync(join(ROOT, 'contracts'))) {
    console.log('RESULT: SKIP 本仓没有 contracts/（非自举环境），功能总览不适用');
    process.exit(0);
  }
  const { markdown: out, counts } = buildFeatureOverviewMarkdown(ROOT);
  if (CHECK) {
    if (!existsSync(OUT)) {
      if (SYNC) {
        writeFileSync(OUT, out, 'utf8');
        console.log('RESULT: PASS 功能总览已自动生成同步');
        process.exit(0);
      }
      console.error('缺 docs/功能总览.md（先跑不带 --check 的生成）');
      process.exit(1);
    }
    const cur = readFileSync(OUT, 'utf8');
    if (cur === out) {
      console.log('RESULT: PASS 功能总览与盘上产物一致');
      process.exit(0);
    }
    if (SYNC) {
      writeFileSync(OUT, out, 'utf8');
      console.log('RESULT: PASS 功能总览已自动同步对齐');
      process.exit(0);
    }
    console.error('docs/功能总览.md 已过期：结构化能力产物变了但没有重新生成。');
    console.log('RESULT: FAIL 功能总览过期（重跑 node skill/gen-feature-overview.mjs）');
    process.exit(1);
  }
  writeFileSync(OUT, out, 'utf8');
  console.log(`已生成 ${relative(ROOT, OUT)}：技能 ${counts.skills}、命令 ${counts.commands}、卡 ${counts.cards}、契约 ${counts.contracts}、砖 ${counts.bricks}、门禁 ${counts.gates}、决策 ${counts.decisions}`);
}
