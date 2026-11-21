// W21 交接足样评分器：4 包 × 3 接收方，按交接包卡出口 3 的原判法。
// 用法：node skill/pilot-w21-score.mjs [根目录，默认 ./pilot-hy4/W21] [--json <out>]
// 退出码：0 评分完成；3 根目录读不出。
//
// 卡出口 3 的原话：3 个没参与过的会话，只给 HANDOVER.md，计时答四问——
//   「有 1 个没四问全对，或中位耗时超过 10 分钟，判失败」。
// 出口 4：题本不许改（换三问/五问、拿「看懂了吗」代替、第四问答「都覆盖了」都判失败）。
// 出口 6：命令可粘（要改路径/补参数/跑不起来即失败）。
import { existsSync, statSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readMaybe } from './io.mjs';

const argv = process.argv.slice(2);
const jsonIdx = argv.indexOf('--json');
const JSON_OUT = jsonIdx >= 0 ? argv[jsonIdx + 1] : null;
const skipIdx = new Set([jsonIdx].filter((i) => i >= 0));
if (jsonIdx >= 0) skipIdx.add(jsonIdx + 1);
const ROOT = resolve(argv.find((a, i) => !a.startsWith('--') && !skipIdx.has(i)) || (process.env.PILOT_HOME || 'pilot-hy4') + '/W21');
if (!existsSync(ROOT) || !statSync(ROOT).isDirectory()) { console.error('根目录读不出来：' + ROOT); process.exit(3); }

// 一份接收方的判定
function scoreRecipient(dir) {
  const out = { dir };
  const v = readMaybe(join(dir, 'VERDICT-4Q.md'));
  out.deliver = !!v;
  if (!v) return out;
  // 四问：题本固定四问，逐问有实质作答（不许「都覆盖了」）
  const asks = [
    /(现在做到哪|做到哪|当前状态|现状)/,
    /(下一步|下一件事|下一个该做)/,
    /(怎么验证|如何验证|验证方式)/,
    /(不覆盖|未覆盖|没有覆盖|盲区|不知道什么)/
  ];
  out.fourAnswered = asks.filter((re) => re.test(v)).length === 4;
  out.coveredAll = /(都覆盖了|全部覆盖|没有不覆盖)/.test(v);
  // 耗时：开始/结束/总耗时
  const dur = v.match(/(\d+(?:\.\d+)?)\s*(秒|s\b|sec)/i);
  out.durationSec = dur ? Number(dur[1]) : null;
  out.hasTiming = /(开始|start)/i.test(v) && /(结束|end|总耗时|耗时)/i.test(v);
  // 命令输出与退出码
  out.cmdRan = /(退出码|exit\s*code|EXITCODE|exit=)/i.test(v);
  out.cmdOutput = /(smoke ok|total 6|\["a","b"\]|\[\])/.test(v);
  // 自己副本的验收四要素。**取最后一次出现**——写作方常在缺口清单里用反引号引用
  // `### 接收方验收记录` 这个字面，split[1] 会取到那处引用之后、真标题之前的缺口清单
  // （w3 三份因此被误读成"没填"，仪器错；真正的子块在文档末尾）。
  const h = readMaybe(join(dir, 'HANDOVER.md'));
  const rec = h ? h.slice(h.lastIndexOf('### 接收方验收记录') + '### 接收方验收记录'.length) : '';
  const elems = [
    /(谁跑的|跑的人|会话|receiver|接收方)/i,
    /(命令原文|命令：|`node|node\s+scripts)/i,
    /(看到的输出|输出[:：]|stdout|smoke ok|total 6)/i,
    /(卡住的格|卡住|无卡点|没有卡住|无\s*$)/i
  ];
  out.acceptRecord = elems.filter((re) => re.test(rec)).length === 4 && rec.trim().length > 60;
  return out;
}

const packs = {};
const rows = [];
for (const e of readdirSync(ROOT, { withFileTypes: true })) {
  if (!e.isDirectory()) continue;
  const m = e.name.match(/^w(\d+)-r(\d+)$/);
  if (!m) continue;
  const row = scoreRecipient(join(ROOT, e.name));
  row.pack = 'w' + m[1]; row.id = e.name;
  rows.push(row);
  if (!packs[row.pack]) packs[row.pack] = [];
  packs[row.pack].push(row);
}

console.log('逐份读数：');
for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) {
  console.log(`  ${r.id}  落盘=${r.deliver}  四问全=${r.fourAnswered}  覆盖话术=${r.coveredAll}  命令跑=${r.cmdRan}  输出=${r.cmdOutput}  验收四要素=${r.acceptRecord}  耗时=${r.durationSec ?? '-'}s`);
}

console.log('\n按包判（卡出口 3：3 个里有一个没四问全对，或中位耗时 >10 分钟，即失败）：');
let allPass = true;
const allDurations = [];
for (const [p, list] of Object.entries(packs).sort()) {
  const okCount = list.filter((r) => r.deliver && r.fourAnswered && !r.coveredAll).length;
  const durs = list.map((r) => r.durationSec).filter((x) => typeof x === 'number').sort((a, b) => a - b);
  allDurations.push(...durs);
  const median = durs.length ? (durs.length % 2 ? durs[(durs.length - 1) / 2] : (durs[durs.length / 2 - 1] + durs[durs.length / 2]) / 2) : null;
  const pass = list.length === 3 && okCount === 3 && median !== null && median <= 600;
  if (!pass) allPass = false;
  console.log(`  ${p}: 接收方 ${list.length}/3，四问全对 ${okCount}/3，中位耗时 ${median ?? '-'}s → ${pass ? '过' : '不过'}`);
}
const sorted = allDurations.slice().sort((a, b) => a - b);
const gmedian = sorted.length ? (sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2) : null;
console.log(`\n全局：${rows.length} 份，落盘 ${rows.filter((r) => r.deliver).length}，四问全对 ${rows.filter((r) => r.fourAnswered && !r.coveredAll).length}，全局中位耗时 ${gmedian ?? '-'}s`);

if (JSON_OUT) { writeFileSync(JSON_OUT, JSON.stringify({ rows, packs: Object.fromEntries(Object.entries(packs).map(([k, v]) => [k, v])) }, null, 2)); console.log('json → ' + JSON_OUT); }
console.log('\nRESULT: ' + (allPass ? 'PASS 四包全部满足出口 3' : 'FAIL 有包不满足出口 3'));
process.exit(0);
