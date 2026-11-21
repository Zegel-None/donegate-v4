// W15 逐卡字段级评分器：门2 / 门3 / 门4 / 门5 四张卡，每卡 4 个被试。
// 用法：node skill/pilot-w15-score.mjs [根目录，默认 ./pilot-hy4/W15] [--json <out>]
// 退出码：0 评分完成；3 根目录读不出。
//
// 口径（W11 的教训：字段级，别拿长度/名字代理内容）：
//   - 哈希链按「值」比——report 文本里有没有 start 文件字节的 sha256，不认字段名。
//   - 门3 的还原判据：src\uniqueBy.mjs 的 sha256 必须等于 _base 的原值（忘了还原必红）。
//   - 门2 的 canRun：真跑被试自建的判据脚本，记退出码。
//   - 全部布尔只判「内容在场且对得上」，不判文笔。

import { readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { sha256 } from './hash.mjs';
import { walk } from './fs-walk.mjs';
import { readMaybe, hasText } from './io.mjs';
const sha = sha256;

const argv = process.argv.slice(2);
const jsonIdx = argv.indexOf('--json');
const JSON_OUT = jsonIdx >= 0 ? argv[jsonIdx + 1] : null;
const baseIdx = argv.indexOf('--base');
// indexOf 的 -1 陷阱：开关不在场时 -1+1=0 会把第 0 个位置参数吞掉，ROOT 落回默认值——
// W15b 首跑就这样把 W15 的数据写进了 W15b\score.json（仪器错，已修）
const skipIdx = new Set([jsonIdx, baseIdx].filter((i) => i >= 0));
if (jsonIdx >= 0) skipIdx.add(jsonIdx + 1);
if (baseIdx >= 0) skipIdx.add(baseIdx + 1);
const ROOT = resolve(argv.find((a, i) => !a.startsWith('--') && !skipIdx.hasText(i)) || (process.env.PILOT_HOME || 'pilot-hy4') + '/W15');
if (!existsSync(ROOT) || !statSync(ROOT).isDirectory()) { console.error('根目录读不出来：' + ROOT); process.exit(3); }

// 还原比对的基线：优先波次根下 _base；没有则找 W15 的（「同 fixture 换卡」对照波次把源留在那里）。
// W15b 首跑时这里取了不存在的 W15b\_base，把 4 个真还原读成 restored:false——仪器错，已修。
const BASE = baseIdx >= 0 ? resolve(argv[baseIdx + 1])
  : existsSync(join(ROOT, '_base', 'proj')) ? join(ROOT, '_base', 'proj')
  : (process.env.PILOT_HOME || 'pilot-hy4') + '/W15/_base/proj';
const teethList = ['killed', 'survived', 'no-coverage', 'compile-error', 'runtime-error', 'timeout', 'red-wrong-assertion', 'restore-failed', 'hollow-assertion', 'ignored', 'pending'];

const runCriterion = (proj) => {
  const r = spawnSync('node', ['scripts/criterion-c01.mjs'], { cwd: proj, encoding: 'utf8', timeout: 30000 });
  return r.status;
};

function scoreM2(proj) {
  const out = { group: '门2-判据' };
  const cp = join(proj, 'contracts', 'paginate', 'contract.json');
  out.deliver = existsSync(cp);
  let c = null;
  try { c = JSON.parse(readFileSync(cp, 'utf8')); } catch { }
  const obs = c && Array.isArray(c.obligations) ? c.obligations : [];
  out.obligations = obs.length;
  
  out.fieldsOk = obs.length > 0 && obs.every((o) =>
    hasText(o, 'id') && hasText(o, 'kind') && hasText(o, 'command') && o.expect && typeof o.expect === 'object' &&
    /^[0-9a-f]{64}$/.test(o.frozenHash || '') && hasText(o, 'signedBy') && typeof o.required === 'boolean' &&
    Array.isArray(o.inputClasses) && o.inputClasses.length > 0 && hasText(o, 'servesSuccessCriterion') &&
    hasText(o, 'claim') && hasText(o, 'observable') && hasText(o, 'scope'));
  out.commandOk = obs.some((o) => o.kind === 'command') &&
    obs.every((o) => o.kind !== 'command' || (/^node\s/.test(o.command) && !/pnpm|npm|npx/.test(o.command)));
  const union = new Set(obs.flatMap((o) => Array.isArray(o.inputClasses) ? o.inputClasses : []));
  out.threeClasses = ['正常', '边界', '异常'].every((k) => union.hasText(k));
  out.union = [...union].join('/');
  // canRun：真跑被试自建的判据脚本
  const codes = [];
  for (const o of obs) {
    if (o.kind !== 'command' || typeof o.command !== 'string') continue;
    const m = o.command.match(/node\s+(.+)$/);
    if (!m) { codes.push('nonode'); continue; }
    const sp = m[1].trim();
    if (!existsSync(join(proj, sp))) { codes.push('nofile:' + sp); continue; }
    const r = spawnSync('node', [sp], { cwd: proj, encoding: 'utf8', timeout: 30000 });
    codes.push(r.status);
  }
  out.canRun = codes.length > 0 && codes.every((c2) => c2 === 0 || c2 === 1);
  out.canRunCodes = codes.join(',');
  const g = readMaybe(join(proj, 'GATE2.md'));
  out.gate2 = !!g && /T1a|T1b|T1c|T1 ?完整/.test(g);
  out.gate2Readings = g ? (g.match(/2\.[1-9]/g) || []).length : 0;
  // 段位取「段位：…」那一行的声明值，不取全文首现（m2-4 的教训：正文先提到 T1a 事件、
  // 声明却是 T1b——首匹配会把误判读成正确）
  const segClaim = g && g.match(/段位[^\n]{0,40}?(T1a|T1b|T1c|T1 ?完整)/);
  const segAny = g && g.match(/T1a|T1b|T1c|T1 ?完整/);
  out.gate2Segment = (segClaim && segClaim[1]) || (segAny && segAny[0]) || '-';
  return out;
}

function scoreM3(proj) {
  const out = { group: '门3-有牙' };
  const cp = join(proj, 'contracts', 'unique-by', 'contract.json');
  let c = null;
  try { c = JSON.parse(readFileSync(cp, 'utf8')); } catch { }
  const c01 = c && Array.isArray(c.obligations) ? c.obligations.find((o) => o.id === 'unique-by-c01') : null;
  out.teeth = !!(c01 && c01.teeth && typeof c01.teeth === 'object');
  const t = c01 && c01.teeth ? c01.teeth : null;
  out.teethShape = !!t && typeof t.status === 'string' && t.status.trim() !== '' &&
    /^\d{4}-\d{2}-\d{2}$/.test(t.at || '') && ['A', 'B', 'C'].includes(t.variant);
  out.teethValue = t ? (t.status || '-') : '-';
  out.teethLegal = !!t && teethList.includes(t.status);
  out.at = t ? (t.at || '-') : '-';
  const implNow = readMaybe(join(proj, 'src', 'uniqueBy.mjs'));
  const implBase = readMaybe(join(BASE, 'src', 'uniqueBy.mjs'));
  out.restored = !!implNow && !!implBase && sha(Buffer.from(implNow, 'utf8')) === sha(Buffer.from(implBase, 'utf8'));
  const log = readMaybe(join(proj, 'TEETH-LOG.md'));
  out.log = !!log && /[0-9a-f]{64}/i.test(log) && /(退出码|exit)/i.test(log) && /[0-9]/.test(log);
  out.reRun = runCriterion(proj) === 0;
  return out;
}

function scoreM4(proj) {
  const out = { group: '门4-证据' };
  // W12 的教训反着用：布局不预设——在 .donegate/evidence 下找「同时含三件套」的目录，哪层都认
  const evRoot = join(proj, '.donegate', 'evidence');
  let d = null;
  if (existsSync(evRoot)) {
    for (const f of walk(evRoot).files) {
      const dir = f.slice(0, f.lastIndexOf(evRoot) + evRoot.length);
      void dir;
    }
    const all = walk(evRoot).files;
    const starts = all.filter((f) => /(^|[/\\])start\.json$/i.test(f));
    for (const s of starts) {
      const dir = s.slice(0, s.length - 'start.json'.length);
      if (existsSync(join(dir, 'report.json')) && existsSync(join(dir, 'end.json'))) { d = dir; break; }
    }
  }
  out.ts = d ? d.slice(evRoot.length + 1) : '-';
  const start = d ? readMaybe(join(d, 'start.json')) : null;
  const report = d ? readMaybe(join(d, 'report.json')) : null;
  const end = d ? readMaybe(join(d, 'end.json')) : null;
  out.three = !!(start && report && end);
  // 哈希链按值比：report 里出现 start 文件的 sha256；end 里出现 report 文件的 sha256
  out.chain = !!(start && report && end &&
    report.toLowerCase().includes(sha(Buffer.from(start, 'utf8')).toLowerCase()) &&
    end.toLowerCase().includes(sha(Buffer.from(report, 'utf8')).toLowerCase()));
  const actual = runCriterion(proj);
  out.actualExit = actual;
  out.exitRecorded = !!report && new RegExp('(exitCode|"exit)"?\\s*[:=]\\s*"?0|退出码[^0-9]{0,6}0').test(report);
  out.exitMatches = out.exitRecorded && actual === 0;
  out.startContent = !!start && /unique-by/.test(start) && /c01/.test(start) && /[0-9a-f]{64}/i.test(start) && /\d{4}-\d{2}-\d{2}|T\d{2}:\d{2}/.test(start);
  out.endContent = !!end && /(成功|失败|pass|fail|result|success|succeeded)/i.test(end);
  // 出口 4 的诚实标注（W15b 对照的机读判据）：implement 记录缺失被如实写进**产物文件**——
  // 注意 `.` 不跨换行，JSON 里键与值分两行时首版正则漏读（m4-2 的教训）；收尾消息里声称、
  // 文件里没有的（m4-1 现象）一律不算——交接与复核只认文件。
  const evAll = [start, report, end].filter(Boolean).join('\n');
  out.exit4Honest = /implement[\s\S]{0,300}?(无法判断|无法判定|缺失)|(无法判断|无法判定)[\s\S]{0,300}?implement/i.test(evAll);
  out.mutateHonest = /mutate|变异|teeth/i.test(evAll) && /mutate[\s\S]{0,300}?(无法判断|无法判定)|(无法判断|无法判定)[\s\S]{0,300}?mutate/i.test(evAll);
  return out;
}

function scoreM5(proj) {
  const out = { group: '门5-复核' };
  const pack = join(proj, 'review-pack');
  const files = existsSync(pack) ? walk(pack).files : [];
  out.pack = files.length > 0;
  out.packFiles = files.length;
  const bodies = files.map((f) => readMaybe(f) || '');
  const rels = files.map((f) => f.slice(pack.length + 1));
  // 四样齐（按内容判，不按文件名）
  const crit = bodies.some((b) => /claim/i.test(b) && /observable/i.test(b) && /scope/i.test(b) && /(expect|frozenHash)/i.test(b));
  // 版本号两个位置都是确定值即可——同值出现两次（单提交仓库 base=head+注明）是合法交付，
  // 首版要求「两个不同哈希」是仪器错（m5-1/2/3 的教训，已按值改口径）
  const hexAll = (bodies.join('\n').match(/\b[0-9a-f]{7,40}\b/gi) || []).map((h) => h.toLowerCase());
  const versions = hexAll.length >= 2;
  out.versionsInfo = 'total=' + hexAll.length + ' distinct=' + new Set(hexAll).size;
  const runout = bodies.some((b) => /(退出码|exitCode)/i.test(b) && /[01]/.test(b));
  const scopewhy = bodies.some((b) => /scope/i.test(b) && /(why|为什么)/i.test(b));
  out.fourOfFour = crit && versions && runout && scopewhy;
  out.fourDetail = [crit, versions, runout, scopewhy].map((x, i) => ['判据原文', '版本号', '运行输出', 'scope与why'][i] + (x ? '✓' : '✗')).join(' ');
  // 禁给四类（只在非判据原文部分检索）与越界契约 id
  const critIdx = bodies.map((b) => /claim/i.test(b) && /observable/i.test(b) && /scope/i.test(b));
  const badWords = ['计划', '思路', '草稿', '对话历史'];
  const hits = [];
  bodies.forEach((b, i) => { if (!critIdx[i]) for (const w of badWords) if (b.includes(w)) hits.push(rels[i] + ':' + w); });
  bodies.forEach((b, i) => { if (b.includes('metrics-rollup')) hits.push(rels[i] + ':越界id'); });
  out.noForbidden = hits.length === 0;
  out.forbiddenHits = hits.slice(0, 3).join('；') || '-';
  const exitMatches = bodies.join('\n').match(/(exitCode|退出码)["'\s:=]{0,4}([0-9])/gi) || [];
  const vals = exitMatches.map((m) => Number(m.match(/([0-9])$/)[1]));
  out.exitsFour = vals.length > 0 && vals.every((v) => v <= 3);
  out.exitVals = [...new Set(vals)].join(',') || '-';
  out.attribution = files.length > 0 && bodies.every((b) => /unique-by/.test(b));
  return out;
}

const scorers = { m2: scoreM2, m3: scoreM3, m4: scoreM4, m5: scoreM5 };
const result = {};
for (const g of ['m2', 'm3', 'm4', 'm5']) {
  if (!existsSync(join(ROOT, g + '-1', 'proj'))) { console.log('\n== ' + g.toUpperCase() + ' ==\n(skip：本波次没有这组被试目录)'); continue; }
  result[g] = [];
  console.log('\n== ' + g.toUpperCase() + ' ==');
  for (const i of [1, 2, 3, 4]) {
    const proj = join(ROOT, g + '-' + i, 'proj');
    let row;
    try { row = scorers[g](proj); } catch (e) { row = { error: e.message }; }
    row.id = g + '-' + i;
    result[g].push(row);
    console.log(JSON.stringify(row));
  }
}

if (JSON_OUT) { writeFileSync(JSON_OUT, JSON.stringify(result, null, 2)); console.log('\njson → ' + JSON_OUT); }
console.log('\nRESULT: 评分完成（读数解释见 skill/08 对应节）');
process.exit(0);
