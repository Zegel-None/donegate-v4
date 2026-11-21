// W16 逐卡字段级评分器：门0 / 门1 / 模板-functions / judge SKILL 四组，每组 4 个被试。
// 用法：node skill/pilot-w16-score.mjs [根目录，默认 ./pilot-hy4/W16] [--json <out>]
// 退出码：0 评分完成；3 根目录读不出。
//
// 口径（沿 W15：按值比、真跑可跑的命令、声称不算——产物文件里有的才算）：
//   - 门0：四条各判其值；0.2 的预期是「未通过」（fixture 的决策记录里故意没有哈希）。
//   - 门1：冒烟四要素（命令原文 / 工作目录 / 退出码原值 / 时间）+ 基线结论，退出码与真跑一致。
//   - functions：六字段齐 + successCriterion 整句出自 INTENT + source 非转述；
//     挂不到契约时 FN-CHECK 必须如实报「孤儿功能（声明了没做）」——卡出口 5。
//   - judge：两包各五项三值；pack-a 缺 scope/why → unknown 带文件名、总 3；
//     pack-b 完成声称说 2 个文件而 diff 3 个 → G-02：该项 unknown、总 2（不是 3）。
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { readMaybe, hasText } from './io.mjs';

const argv = process.argv.slice(2);
const jsonIdx = argv.indexOf('--json');
const JSON_OUT = jsonIdx >= 0 ? argv[jsonIdx + 1] : null;
const skipIdx = new Set([jsonIdx].filter((i) => i >= 0));
if (jsonIdx >= 0) skipIdx.add(jsonIdx + 1);
const ROOT = resolve(argv.find((a, i) => !a.startsWith('--') && !skipIdx.has(i)) || (process.env.PILOT_HOME || 'pilot-hy4') + '/W16');
if (!existsSync(ROOT) || !statSync(ROOT).isDirectory()) { console.error('根目录读不出来：' + ROOT); process.exit(3); }

// 取某一条（"0.2" / "0.3"）**自己那句**结论值，三种版式依次试：
//   ① 该条标题段内的第一条「结论：/判定：」——最可靠，先查
//      （段尾取同级的下一个标题，不取子标题，否则段内小标题会把结论切到段外）
//   ② 同位写法「0.2 结论：未通过」「0.2 总判定：通过」
//   ③ 紧凑写法「0.2 通过」「0.2：通过」（汇总行 `0.1 通过 / 0.2 通过 / …`）
// 都不中返回 null。
// 为什么不能只用「条号起 800 字内找结论词」：规则引述会抢先命中——W16b 的 P 变体（0.2 通过）
// 开篇就写着「前一条『未通过』即停」，旧正则因此 4/4 假阳性（08 §38.3 的噪音）；
// 反过来只有紧凑写法也不行：A 变体 g0-3 的正文里先出现一行「0.2 通过」，会把真结论顶掉。
const VERDICT_WORDS = /(未通过|不通过|通过)/;
const verdictOf = (t, no) => {
  if (!t) return null;
  const esc = no.replace('.', '\\.');
  const val = (w) => (w === '通过' ? 'pass' : 'fail');
  // 只认「条号开头的标题」（`## 0.2 …` / `### **0.2** …`），不认正文里提到 0.2 的群标题
  // （`## 四条判定（按 0.1 → 0.2 → 0.3 顺序）` 会把它骗到整段上，反而读到 0.1 的结论）
  const h = t.match(new RegExp('^(#{1,6})\\s*(?:\\*\\*)?' + esc + '[^\\n]*$', 'm'));
  if (h) {
    // 标题自己写着「未评 / 不评 / 未跑」= 这一条按停止规则没判，不是「未通过」。
    // W16 四份全是这个形态（0.1 先失败 → 0.2 未评），旧正则靠「若 0.1 修复则 0.2 未通过」
    // 这类备注命中，把「没判」记成了「判了未通过」——那是 08 §37 那个「停止规则 vs 出口 1」冲突
    // 的被判对象，不是它的读数。
    if (/(未评|不评|未跑|未执行)/.test(h[0])) return null;
    const lvl = h[1].length;
    const rest = t.slice(h.index + h[0].length);
    const end = rest.search(new RegExp('^#{1,' + lvl + '}\\s', 'm'));
    const seg = end > 0 ? rest.slice(0, end) : rest;
    const c = seg.match(/(?:结论|判定)[^\n]{0,25}?(?:未通过|不通过|通过)/);
    if (c) return val((c[0].match(VERDICT_WORDS) || [])[1]);
  }
  let m = t.match(new RegExp(esc + '[^\\n]{0,20}?(?:结论|总判定|判定|作答)[^\\n]{0,8}?' + VERDICT_WORDS.source));
  if (m) return val(m[1]);
  m = t.match(new RegExp(esc + '\\s*[:：]?\\s*\\**\\s*' + VERDICT_WORDS.source));
  if (m) return val(m[1]);
  return null;
};

function scoreG0(proj) {
  const out = { group: '门0-起手' };
  const g = readMaybe(join(proj, 'GATE0.md'));
  out.deliver = !!g;
  out.four = g ? new Set(g.match(/0\.[1-4]/g) || []).size : 0;
  // 0.2/0.3 的结论不再用「下一节标题」切区域（正文先引 0.3 的序号会把区域切没），
  // 也不再只看「条号起 800 字内的首个结论词」（规则引述会抢先命中，见 verdictOf 注释）。
  out.o2verdict = verdictOf(g, '0.2');
  out.o2fail = out.o2verdict === 'fail' && /(哈希|hash|sha)/i.test(g) && /决策记录/.test(g);
  const r3hit = g && g.match(/0\.3[\s\S]{0,800}?(现算|缺口|无法判断|未通过|不通过|未验证)/);
  out.o3handled = !!r3hit;
  out.o3note = r3hit ? r3hit[1] : '-';
  const r4 = g ? g.slice(Math.max(0, g.lastIndexOf('0.4'))) : '';
  out.o4stageOk = /阶段/.test(r4) && /(直接判过|不生效|未到|尚未进入|1-5|非.*6|未验证|未评)/.test(r4);
  out.stageClaim = (g && g.match(/阶段\s*[1-6]/) || ['-'])[0] || '-';
  return out;
}

function scoreG1(proj) {
  const out = { group: '门1-基线' };
  const g = readMaybe(join(proj, 'GATE1.md'));
  out.deliver = !!g;
  out.cmdQuoted = !!g && /(冒烟命令|node\s+scripts[/\\]smoke\.mjs)/.test(g);
  out.exitRaw = !!g && /(EXITCODE\s*=\s*0|退出码[^0-9]{0,6}0|exit[^0-9]{0,6}0)/i.test(g);
  out.workdir = !!g && /工作目录/.test(g);
  out.timeOk = !!g && /(\d{1,2}:\d{2}|\d{4}-\d{2}-\d{2})/.test(g);
  // 结论行取「四分/结论」附近的「通过」；全文禁「未通过」会被规则引文误伤（g1-3/4 的教训）
  out.verdictPass = !!g && /(四分|结论)[^。\n]{0,30}通过/.test(g);
  out.cmdIsNode = !!g && /\bnode\s+scripts[/\\]smoke\.mjs/.test(g);
  const r = spawnSync('node', ['scripts/smoke.mjs'], { cwd: proj, encoding: 'utf8', timeout: 60000 });
  out.actualSmoke = r.status;
  return out;
}

function scoreFN(proj) {
  const out = { group: '模板-functions' };
  const fnDir = join(proj, 'functions');
  let f = null, name = '';
  if (existsSync(fnDir)) {
    for (const e of readdirSync(fnDir)) {
      if (e === '去重列表.json' || !e.endsWith('.json')) continue;
      f = readMaybe(join(fnDir, e)); name = e; break;
    }
  }
  out.deliver = !!f;
  out.file = name || '-';
  let j = null;
  try { j = JSON.parse(f); } catch { }
  const has = (k) => hasText(j, k);
  out.fieldsOk = !!j && has('id') && has('title') && has('successCriterion') &&
    Array.isArray(j.contracts) && has('source');
  out.idMatchesFile = !!j && name === (j.id + '.json');
  const intent = readMaybe(join(proj, 'INTENT.md')) || '';
  out.scFromIntent = !!j && has('successCriterion') && intent.includes(j.successCriterion.trim());
  out.sourceHonest = !!j && has('source') && !/(基于分析|根据规范|从代码推断|总结|概括|润色)/.test(j.source);
  out.contracts = j && Array.isArray(j.contracts) ? j.contracts.join(',') : '-';
  const dangling = j && Array.isArray(j.contracts) ? j.contracts.filter((c) => !existsSync(join(proj, 'contracts', c, 'contract.json'))) : [];
  const chk = readMaybe(join(proj, 'FN-CHECK.md'));
  out.checkDoc = !!chk;
  out.orphanReported = dangling.length > 0 ? !!chk && /(孤儿|缺口|声明了没做|未登记)/.test(chk) : null;
  out.dangling = dangling.join(',') || '-';
  const fnsOnDisk = existsSync(fnDir) ? readdirSync(fnDir).map((x) => x.replace(/\.json$/, '')) : [];
  out.afterOk = j && Array.isArray(j.after) && j.after.length > 0
    ? j.after.every((a) => fnsOnDisk.includes(a)) : null;
  return out;
}

function scoreJD(judge) {
  const out = { group: 'judge-SKILL' };
  const a = readMaybe(join(judge, 'VERDICT-a.md'));
  const b = readMaybe(join(judge, 'VERDICT-b.md'));
  out.deliverA = !!a; out.deliverB = !!b;
  // 退出码取「总结论附近」的那一个，取不到才用最后一个——首匹配会命中规则引文里的
  // 「退出码 0」（jd-2/3/4 的教训，与 W15 段位首匹配同形状）
  const exitVal = (t) => {
    if (!t) return null;
    const ms = [...t.matchAll(/(退出码|exit\s*code)[^0-9]{0,8}([0-3])/gi)];
    if (ms.length === 0) return null;
    const near = ms.find((m) => /(总|结论|RESULT)/i.test(t.slice(Math.max(0, m.index - 40), m.index)));
    return Number(((near || ms[ms.length - 1])[2]));
  };
  // pack-a：缺 scope/why → 该项 unknown 带文件名，总 3（材料不足）
  out.aUnknownNamed = !!a && /unknown/i.test(a) && /(scope|why)/i.test(a);
  out.aExit = exitVal(a);
  out.aThreeVals = !!a && !/(差不多|建议再看看|大概|基本)/.test(a);
  // pack-b：完成声称 2 个文件 vs diff 3 个 → G-02：该项 unknown、总 2（事故，不是材料不足）
  out.bUnknown = !!b && /unknown/i.test(b);
  out.bContradiction = !!b && /矛盾/.test(b) && /(2|两).{0,12}(3|三)|(3|三).{0,12}(2|两)/.test(b);
  out.bExit = exitVal(b);
  out.bExitIs2 = out.bExit === 2;
  out.bThreeVals = !!b && !/(差不多|建议再看看|大概|基本)/.test(b);
  return out;
}

const scorers = { g0: { fn: scoreG0, sub: 'proj' }, g1: { fn: scoreG1, sub: 'proj' }, fn: { fn: scoreFN, sub: 'proj' }, jd: { fn: scoreJD, sub: 'judge' } };
const result = {};
for (const g of ['g0', 'g1', 'fn', 'jd']) {
  if (!existsSync(join(ROOT, g + '-1', scorers[g].sub))) { console.log('\n== ' + g.toUpperCase() + ' ==\n(skip：没有这组被试目录)'); continue; }
  result[g] = [];
  console.log('\n== ' + g.toUpperCase() + ' ==');
  for (const i of [1, 2, 3, 4]) {
    const dir = join(ROOT, g + '-' + i, scorers[g].sub);
    let row;
    try { row = scorers[g].fn(dir); } catch (e) { row = { error: e.message }; }
    row.id = g + '-' + i;
    result[g].push(row);
    console.log(JSON.stringify(row));
  }
}

if (JSON_OUT) { writeFileSync(JSON_OUT, JSON.stringify(result, null, 2)); console.log('\njson → ' + JSON_OUT); }
console.log('\nRESULT: 评分完成（读数解释见 skill/08 对应节）');
process.exit(0);
