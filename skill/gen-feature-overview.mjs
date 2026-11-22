// 功能总览生成器：从盘上产物生成 `docs/功能总览.md`，并提供 --check 防止它过期。
//
// 为什么需要它：项目写到后面，「有哪些功能、有哪些门禁、接了多少砖」会散在十几个文件里，
// 新会话读不完也记不住。人手写一份总览，两天就与实现分叉（本仓已有前例：skill/15 的状态列
// 与注册表不一致）。所以这份总览**只由脚本生成，不许手改**；改了实现不重新生成，--check 就红。
//
// 用法：
//   node skill/gen-feature-overview.mjs           生成/覆盖 docs/功能总览.md
//   node skill/gen-feature-overview.mjs --check    只核对，不写盘；与生成结果不一致退 1
// 退出码（§八 四值）：0 一致 / 1 过期或不一致 / 2 产物结构损坏 / 3 读不出
//
// 诚实边界：它只枚举「盘上能读到的东西」（技能、命令、卡、契约、工具、门禁、台账），
// 不判断这些能力是否好用，也不包含状态读数——状态是会变的，读数请跑 donegate status。
import { existsSync, readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonStrict } from './io.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const OUT = join(ROOT, 'docs', '功能总览.md');
const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');

const lineCount = (p) => {
  try { return readFileSync(p, 'utf8').split(/\r?\n/).length; } catch { return 0; }
};
const listFiles = (dir, filter) => {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && filter(e.name))
      .map((e) => e.name)
      .sort();
  } catch { return []; }
};

// ── 1. 技能（根目录下带 SKILL.md 的目录）──
const skills = [];
for (const e of readdirSync(ROOT, { withFileTypes: true })) {
  if (!e.isDirectory()) continue;
  const p = join(ROOT, e.name, 'SKILL.md');
  if (!existsSync(p)) continue;
  const t = readFileSync(p, 'utf8');
  const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  const fm = m ? m[1] : '';
  const nameMatch = fm.match(/^name:\s*(.+)$/m);
  const name = nameMatch ? nameMatch[1].trim() : e.name;
  // 说明取块标量正文的第一行（description: >- 之后的第一条非空行）
  const after = fm.split(/^description:\s*[>|]-?\s*$/m)[1] || '';
  const firstLine = after.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '（description 未用块标量）';
  skills.push({ dir: e.name, name, firstLine, lines: lineCount(p) });
}

// ── 2. 十二条命令（从 HELP_TEXT 解析，避免手抄）──
const cliPath = join(ROOT, 'runner', 'donegate.mjs');
if (!existsSync(cliPath)) { console.error('读不出 runner/donegate.mjs'); process.exit(3); }
const cli = readFileSync(cliPath, 'utf8');
const helpMatch = cli.match(/const HELP_TEXT = \[([\s\S]*?)\]\.join\('\\n'\)/);
const helpBlock = helpMatch ? helpMatch[1] : '';
const commands = [];
for (const line of helpBlock.split(/\r?\n/)) {
  // 帮助文本每行形如： '  init [dir]                        初始化项目骨架（已存在退 3）',
  const m = line.match(/^\s*'\s{2}(.+?)(?:\s{2,}(.*?))?',?\s*$/);
  if (!m) continue;
  const cmd = m[1].trim();
  if (!cmd || cmd === 'help') continue;
  commands.push({ cmd, desc: (m[2] || '').trim() });
}

// ── 3. 操作卡（门卡与模板分列）──
const cardDir = join(ROOT, 'donegate', 'references');
const allCards = listFiles(cardDir, (n) => n.endsWith('.md'));
const gateCards = allCards.filter((n) => /^门\d/.test(n));
const templates = allCards.filter((n) => n.startsWith('模板-'));
const otherCards = allCards.filter((n) => !/^门\d/.test(n) && !n.startsWith('模板-'));

// ── 4. 契约 ──
const contractDir = join(ROOT, 'contracts');
const contracts = [];
if (existsSync(contractDir)) {
  for (const e of readdirSync(contractDir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const r = readJsonStrict(join(contractDir, e.name, 'contract.json'));
    if (!r.ok || !r.value) { console.error('契约读不出：' + e.name); process.exit(2); }
    contracts.push({
      id: r.value.id,
      title: r.value.title || '',
      obligations: Array.isArray(r.value.obligations) ? r.value.obligations.length : 0,
      provisional: r.value.provisional === true
    });
  }
  contracts.sort((a, b) => a.id.localeCompare(b.id));
}

// ── 5. 工具（注册表 + 能力清单）──
const regRes = readJsonStrict(join(ROOT, 'adapters.registry.json'));
if (!regRes.ok) { console.error('adapters.registry.json 读不出'); process.exit(3); }
const adapters = (regRes.value.adapters || []).slice().sort((a, b) => String(a.tool).localeCompare(String(b.tool)));
const bricks = adapters.map((a) => {
  const capPath = join(ROOT, 'bricks', a.tool, 'capabilities.json');
  const c = readJsonStrict(capPath);
  const caps = c.ok && c.value ? c.value : null;
  return {
    tool: a.tool,
    role: a.role,
    stage: a.stage,
    observables: caps && Array.isArray(caps.observables) ? caps.observables.length : 0,
    wired: caps && Array.isArray(caps.observables) ? caps.observables.filter((o) => o.wired === true).length : 0,
    state: caps && caps.disposition ? caps.disposition.state : '（缺能力清单）',
    requiresProject: caps && Array.isArray(caps.requiresProject) ? caps.requiresProject : []
  };
});

// ── 6. 门禁脚本与结构自检 ──
const gateScripts = listFiles(join(ROOT, 'skill'), (n) => /^check-.*\.mjs$/.test(n));
const toolScripts = listFiles(join(ROOT, 'tools'), (n) => n.endsWith('.mjs'));

// ── 7. 台账与基线 ──
const ledgerRes = readJsonStrict(join(ROOT, 'ledger.json'));
const wiringRes = readJsonStrict(join(ROOT, 'skill', 'wiring-baseline.json'));
const escapeLines = (() => {
  try { return readFileSync(join(ROOT, 'escapes.jsonl'), 'utf8').split(/\r?\n/).filter((l) => l.trim()).length; } catch { return 0; }
})();
const batchLines = (() => {
  try { return readFileSync(join(ROOT, 'batches.jsonl'), 'utf8').split(/\r?\n/).filter((l) => l.trim()).length; } catch { return 0; }
})();
const decisions = listFiles(join(ROOT, 'decisions'), (n) => n.endsWith('.md'));
const pawns = {
  bricks: ledgerRes.ok && Array.isArray(ledgerRes.value.bricks) ? ledgerRes.value.bricks.length : 0,
  pending: wiringRes.ok && Array.isArray(wiringRes.value.pending) ? wiringRes.value.pending.length : 0,
  advisory: wiringRes.ok && Array.isArray(wiringRes.value.advisory) ? wiringRes.value.advisory.length : 0,
  escapes: escapeLines,
  batches: batchLines
};

// ── 8. 自检套件项数（从套件清单数，不用手写）──
const selfCheckItems = (() => {
  const t = readFileSync(join(ROOT, 'skill', 'check-escapes.mjs'), 'utf8');
  // 套件定义形如：const suites = [ ['a.mjs', []], ... ];
  const blockMatch = t.match(/const suites = \[([\s\S]*?)\n  \];/) || t.match(/const suites = \[([\s\S]*?)\];/);
  const block = blockMatch ? blockMatch[1] : null;
  if (block === null) return '?';
  return (block.match(/^\s*\['/gm) || []).length;
})();


// ── 8b. 公共组件与原语导出自动提取（防止业务层重复手搓）──
const SHARED_LIBS = [
  ['skill/adapters/_shared.mjs', '适配器公共底座：9 步协议流、脏树/禁词/越权传参/哈希落盘（具体适配器必调，禁直引 crypto/child_process）'],
  ['skill/hash.mjs', 'SHA-256、契约冻结哈希与材料集归一化指纹（全仓禁重复手写 createHash）'],
  ['skill/io.mjs', '严格 UTF-8（自动剥 BOM）JSON 与文本安全读取'],
  ['skill/fs-walk.mjs', '跨平台受控目录递归遍历与扩展名过滤'],
  ['skill/assert.mjs', '零依赖自检与夹具计数器断言原语'],
  ['skill/schema-lite.mjs', '零依赖契约与 JSON 对象结构校验'],
  ['runner/atlas/humanize.mjs', '全景沙盘大白话翻译器与一键发给 AI 自然语言指令生成器']
];
function extractExports(relFile) {
  const full = join(ROOT, relFile);
  if (!existsSync(full)) return [];
  const src = readFileSync(full, 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/^export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)/gm)) names.add(m[1] + '()');
  for (const m of src.matchAll(/^export\s+(?:const|let)\s+([A-Za-z0-9_$]+)/gm)) names.add(m[1]);
  return [...names];
}
const sharedRows = SHARED_LIBS.map(([relFile, roleDesc]) => ({
  relFile,
  exports: extractExports(relFile),
  lines: lineCount(join(ROOT, relFile)),
  roleDesc
}));

// ── 组装 ──
const L = [];
L.push('# 功能总览（自动生成，不要手改）');
L.push('');
L.push('> 本文件由 `node skill/gen-feature-overview.mjs` 从盘上产物生成。**手改会在下一次 `--check` 时判红**；');
L.push('> 加技能、加命令、加操作卡、加契约、加工具、加门禁之后，重跑一次生成即可。');
L.push('> 本文只列「有什么」，不列状态读数——状态每轮都在变，请跑 `node runner/donegate.mjs status`。');
L.push('');
L.push('## 一、对外能力：三个技能');
L.push('');
L.push('| 技能目录 | 名字 | 它负责什么（frontmatter 首句） | SKILL.md 行数 |');
L.push('|---|---|---|---|');
for (const s of skills) L.push(`| \`${s.dir}/\` | \`${s.name}\` | ${s.firstLine} | ${s.lines} |`);
L.push('');
L.push('## 二、十二条命令');
L.push('');
L.push('十二条是设计里刻意压住的数；`contract freeze` 有「实现前冻结」与「实现后签收」两种用法，所以下表共 13 行。');
L.push('');
L.push('| 命令 | 用途 |');
L.push('|---|---|');
for (const c of commands) L.push(`| \`${c.cmd}\` | ${c.desc || '（帮助文本未写用途）'} |`);
L.push('');
L.push('## 三、操作卡与门');
L.push('');
L.push(`- 门卡 **${gateCards.length}** 张：${gateCards.map((n) => '`' + n.replace('.md', '') + '`').join('、')}`);
L.push(`- 模板 **${templates.length}** 张：${templates.map((n) => '`' + n.replace('.md', '').replace('模板-', '') + '`').join('、')}`);
L.push(`- 其余卡片 **${otherCards.length}** 张：${otherCards.map((n) => '`' + n.replace('.md', '') + '`').join('、')}`);
L.push(`- 操作卡合计 **${allCards.length}** 张，位置在 \`donegate/references/\``);
L.push('');
L.push('## 四、契约（判据的载体）');
L.push('');
L.push('| 契约 | 标题 | 判据条数 | 状态 |');
L.push('|---|---|---|---|');
for (const c of contracts) L.push(`| \`${c.id}\` | ${c.title} | ${c.obligations} | ${c.provisional ? 'provisional（未冻结）' : '已冻结'} |`);
L.push('');
L.push('## 五、外部工具（适配器层接入的工具）');
L.push('');
L.push(`共 **${bricks.length}** 块；下表「观测」指能力清单里登记的可观测量数，「接线」指其中已接成判据的数量。`);
L.push('');
L.push('| 工具 | 角色 | 阶段 | 观测 | 接线 | 处置 | 需要的项目条件 |');
L.push('|---|---|---|---|---|---|---|');
for (const b of bricks) {
  L.push(`| \`${b.tool}\` | ${b.role} | ${b.stage} | ${b.observables} | ${b.wired} | ${b.state} | ${b.requiresProject.length ? b.requiresProject.join('、') : '—'} |`);
}
L.push('');
L.push('## 六、门禁与结构自检');
L.push('');
L.push(`- 提交前自检套件：**${selfCheckItems}** 项（入口 \`node skill/check-escapes.mjs --self-check\`）`);
L.push(`- 门禁脚本 **${gateScripts.length}** 个：${gateScripts.map((n) => '`' + n.replace('.mjs', '') + '`').join('、')}`);
L.push(`- 设计档案自检 **${toolScripts.length}** 个（\`tools/\`，发布物）：${toolScripts.map((n) => '`' + n.replace('.mjs', '') + '`').join('、')}`);
L.push('');
L.push('## 七、台账与基线');
L.push('');
L.push('| 台账 | 条数 | 它回答什么问题 |');
L.push('|---|---|---|');
L.push(`| \`adapters.registry.json\` | ${adapters.length} 个工具 | 每个工具的阶段、角色、替哪条判据作证、盲区 |`);
L.push(`| \`ledger.json\` | ${pawns.bricks} 条 | 工具何时入网、是否连续三批没改变动作 |`);
L.push(`| \`batches.jsonl\` | ${pawns.batches} 批 | 每次扩容的批次摘要 |`);
L.push(`| \`bricks/<tool>/capabilities.json\` | ${bricks.filter((b) => b.observables > 0).length} 份 | 每个工具能观测什么、我们接了哪些、为什么不接另外那些 |`);
L.push(`| \`skill/wiring-baseline.json\` | 欠账 ${pawns.pending} 条 / advisory ${pawns.advisory} 条 | 哪些声明还没接线、哪些决定不接（附理由） |`);
L.push(`| \`escapes.jsonl\` | ${pawns.escapes} 条 | 全绿之后仍漏掉的 bug 与其根因门禁 |`);
L.push(`| \`decisions/\` | ${decisions.length} 份 | 运行期决策：为什么这么定、什么条件下翻案 |`);
L.push('');
L.push('## 八、公共组件与原语速查表（禁止业务层重复手搓）');
L.push('');
L.push('写新适配器、门禁或子模块前**先查下表**；新建适配器直接运行脚手架 `node skill/new-adapter.mjs <tool> --stage <N>`（生成约 31 行填空模板，自动接入 `_shared.mjs`）。`M6` 与 `C6` 门禁在提交前与自检时机械拦截绕过公共库的手搓写法。');
L.push('');
L.push('| 公共模块 | 行数 | 自动提取的导出接口 | 职责与防手搓红线 |');
L.push('|---|---|---|---|');
for (const sr of sharedRows) {
  L.push(`| \`${sr.relFile}\` | ${sr.lines} | ${sr.exports.map((e) => '\`' + e + '\`').join('、')} | ${sr.roleDesc} |`);
}
L.push('| `skill/new-adapter.mjs` | ' + lineCount(join(ROOT, 'skill/new-adapter.mjs')) + ' | CLI 脚手架（`--self-test`） | 一键生成 ≤45 行薄适配器模板，零直引底层模块 |');
L.push('');
L.push('## 九、怎么用这一页');
L.push('');
L.push('1. **想知道项目有什么功能**：读第一、二、三节；要细节顺着路径点进去。');
L.push('2. **想知道某个工具够不够格**：读第五节与 `bricks/<tool>/capabilities.json`。');
L.push('3. **想写新适配器或新门禁脚本**：先查第八节公共原语表或跑 `node skill/new-adapter.mjs <tool>`，严禁重复手搓协议样板或哈希函数。');
L.push('4. **想知道哪些事还没做完**：跑 `node runner/donegate.mjs gaps`，不要看这一页（这一页不记状态）。');
L.push('5. **加了东西之后**：重跑本生成器；忘记重跑时 `--self-check` 会红。');
L.push('');

const out = L.join('\n');
if (CHECK) {
  // 非自举环境（没有 contracts/ 的仓库，例如公开分发包）不生成也不核对这份总览：
  // 它列的是私有仓自己的契约、工具与台账，公开包里没有这些对象。此时按「无法判断」处置为 SKIP，
  // 让公开仓的 --self-check 保持全绿，而不是让它因为一个不适用的检查变红。
  if (!existsSync(join(ROOT, 'contracts'))) {
    console.log('RESULT: SKIP 本仓没有 contracts/（非自举环境），功能总览不适用');
    process.exit(0);
  }
  if (!existsSync(OUT)) { console.error('缺 docs/功能总览.md（先跑不带 --check 的生成）'); process.exit(1); }
  const cur = readFileSync(OUT, 'utf8');
  if (cur === out) { console.log('RESULT: PASS 功能总览与盘上产物一致'); process.exit(0); }
  console.error('docs/功能总览.md 已过期：盘上产物变了但没有重新生成。');
  console.log('RESULT: FAIL 功能总览过期（重跑 node skill/gen-feature-overview.mjs）');
  process.exit(1);
}
writeFileSync(OUT, out, 'utf8');
console.log(`已生成 ${relative(ROOT, OUT)}：技能 ${skills.length}、命令 ${commands.length}、卡 ${allCards.length}、契约 ${contracts.length}、砖 ${bricks.length}、门禁 ${gateScripts.length}、决策 ${decisions.length}`);
