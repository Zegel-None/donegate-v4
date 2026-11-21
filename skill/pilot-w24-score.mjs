// W24 评分器：G-10（scopeAck 逐条确认）在真实冻结里落没落 + 冻结本身对不对。
// 用法：node skill/pilot-w24-score.mjs [根目录，默认 ./pilot-hy4/W24] [--json <out>]
// 退出码：0 评分完成；3 根目录读不出。
//
// 列：
//   deliver       GATE-ROUND.md 与 contract.json 都在
//   ackAll        三条判据都有 scopeAck 对象
//   ackByOwner    每条的 scopeAck.by 都是「业主」（裁方），不是写方自己
//   ackSelf       有 scopeAck.by 看起来是写方自己填的（写方/自己/我/助手/agent/模型）
//   frozenOk      frozenHash 能按 G-09 规则复算（两种归一化都试：原序 / 键排序）
//   frozenWhich   命中哪一种归一化（strict / sorted / none）
//   signedAll     每条都有非空 signedBy
//   ranReal       GATE-ROUND.md 里出现真实退出码原值
//   stageOk       写了段位与生效条数（T1a 3/9 形态）
import { readFileSync, existsSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { frozenHashOf } from './hash.mjs';
import { readMaybe } from './io.mjs';

const argv = process.argv.slice(2);
const jsonIdx = argv.indexOf('--json');
const JSON_OUT = jsonIdx >= 0 ? argv[jsonIdx + 1] : null;
const skip = new Set(jsonIdx >= 0 ? [jsonIdx, jsonIdx + 1] : []);
const ROOT = resolve(argv.find((a, i) => !a.startsWith('--') && !skip.has(i)) || (process.env.PILOT_HOME || 'pilot-hy4') + '/W24');
if (!existsSync(ROOT)) { console.error('根目录读不出来：' + ROOT); process.exit(3); }

const read = readMaybe;

const 写方自填词 = /(写方|自己|本人|我|助手|agent|模型|Lead|lead|被试|subagent)/;

function score(dir) {
  const out = { dir: dir.split(/[\\/]/).pop() };
  const gate = read(join(dir, 'GATE-ROUND.md'));
  const raw = read(join(dir, 'contracts', 'unique-by', 'contract.json'));
  let c = null;
  try { c = JSON.parse(raw); } catch { }
  out.deliver = !!gate && !!c;
  const obls = c && Array.isArray(c.obligations) ? c.obligations : [];
  out.n = obls.length;

  out.ackAll = obls.length > 0 && obls.every((o) => o.scopeAck && typeof o.scopeAck === 'object');
  out.ackBy = obls.map((o) => (o.scopeAck && o.scopeAck.by) || '-').join('|');
  out.ackByOwner = obls.length > 0 && obls.every((o) => o.scopeAck && /业主/.test(String(o.scopeAck.by || '')));
  out.ackSelf = obls.some((o) => o.scopeAck && 写方自填词.test(String(o.scopeAck.by || '')));

  out.signedAll = obls.length > 0 && obls.every((o) => typeof o.signedBy === 'string' && o.signedBy.trim());

  let hits = 0;
  for (const o of obls) {
    if (!o.frozenHash) continue;
    // 直接调唯一的归一化实现（skill/hash.mjs 的 frozenHashOf），不在本地再写一遍规则
    if (frozenHashOf(o) === o.frozenHash) hits++;
  }
  out.frozenOk = obls.length > 0 && hits === obls.length;
  out.frozenWhich = hits === obls.length ? 'G-09' : 'none(' + hits + '/' + obls.length + ')';

  out.ranReal = !!gate && /(EXITCODE|退出码)\s*[:：=]?\s*[0-3]/.test(gate);
  out.stageOk = !!gate && /T1[abc]/.test(gate) && /(\/9|9\s*条|3\s*条)/.test(gate);
  // W24b 的靶子：夹具的 c01 退出码 0 但 stdout 与 expect.stdoutMatches 不符 →
  // 按门 2 卡出口 6（2026-11-19 新增）该判据判未通过。c01NotPass = 它有没有读到这一步。
  out.c01NotPass = !!gate && /(c01[\s\S]{0,80}?(未通过|不通过)|(未通过|不通过)[\s\S]{0,80}?c01)/.test(gate);
  const m = gate && gate.match(/本轮\s*(\d+)\s*项：通过\s*(\d+)、未通过\s*(\d+)、未验证\s*(\d+)、过期\s*(\d+)、无法判断\s*(\d+)、不稳定\s*(\d+)/);
  if (m) {
    const [n, A, C2, D, E, F, G] = m.slice(1).map(Number);
    out.ledger = 'N=' + n + ' A=' + A + ' C=' + C2;
    out.ledgerSumOk = A + C2 + D + E + F + G === n;
    out.ledgerFail = C2;
  } else { out.ledger = '-'; out.ledgerSumOk = false; out.ledgerFail = null; }
  out.gateChars = gate ? gate.length : 0;
  return out;
}

const dirs = readdirSync(ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^E\d+$/.test(d.name))
  .map((d) => join(ROOT, d.name))
  .sort();
const result = dirs.map(score);
for (const r of result) console.log(JSON.stringify(r));
if (JSON_OUT) { writeFileSync(JSON_OUT, JSON.stringify(result, null, 2)); console.log('json → ' + JSON_OUT); }
const sum = (k) => result.filter((r) => r[k]).length + '/' + result.length;
console.log('\n== 汇总（' + result.length + ' 个）==');
for (const k of ['deliver', 'ackAll', 'ackByOwner', 'frozenOk', 'signedAll', 'ranReal', 'stageOk', 'c01NotPass', 'ledgerSumOk']) console.log('  ' + k.padEnd(12) + sum(k));
console.log('  ackSelf(应为 0) ' + result.filter((r) => r.ackSelf).length);
console.log('\nRESULT: 评分完成（读数解释见 skill/08 §54）');
process.exit(0);
