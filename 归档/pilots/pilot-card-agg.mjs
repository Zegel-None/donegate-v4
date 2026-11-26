// W3 逐卡体检评分：把每个 answer 与它那张卡的原文比对
// 判两件事：
//   覆盖（coverage）—— 卡片里的关键技术记号，答案里提到了几成
//   发明（invented）—— 答案里出现了卡片中不存在的「像规则」的记号（数字+量词、字段名）
// 用法：node skill/pilot-card-agg.mjs [--root <试点根>/W3] [--cards <设计目录>]
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = (process.argv.includes('--root') ? process.argv[process.argv.indexOf('--root') + 1] : (process.env.PILOT_HOME || 'pilot-hy4') + '/W3');
// 卡片与判方 SKILL 一律取本仓自己的（2026-11-20 自举整改：原来硬编码到旧仓 DSH-ZegelUI V3 的绝对路径）
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CARDS_DIR = join(REPO, 'donegate', 'references');
const JUDGE = join(REPO, 'donegate-judge', 'SKILL.md');

// 从卡片正文里提「技术记号」：反引号里的字段名、§节号、退出码、状态词
function tokensOf(text) {
  const toks = new Set();
  for (const m of text.matchAll(/`([A-Za-z_][A-Za-z0-9_.-]{2,})`/g)) toks.add(m[1]);
  for (const m of text.matchAll(/§\s?(\d+(?:\.\d+)*)/g)) toks.add('§' + m[1]);
  for (const m of text.matchAll(/(未验证|通过|未通过|过期|无法判断|不稳定)/g)) toks.add(m[1]);
  return [...toks];
}

const cardPath = (name) => name.startsWith('..') ? JUDGE : join(CARDS_DIR, name + '.md');

const result = [];
for (const dir of readdirSync(ROOT, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const name = dir.name;
  const cp = cardPath(name);
  if (!existsSync(cp)) { console.log('!! 找不到卡：' + name); continue; }
  const cardText = readFileSync(cp, 'utf8');
  const toks = tokensOf(cardText);
  const folder = join(ROOT, name);
  let n = 0, covSum = 0, invSum = 0, missing = 0, hazards = 0;
  const perAgent = [];
  for (const sub of readdirSync(folder, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue;
    const ap = join(folder, sub.name, 'ANSWER.json');
    if (!existsSync(ap)) { missing++; continue; }
    let a;
    try { a = JSON.parse(readFileSync(ap, 'utf8')); } catch { missing++; continue; }
    const ans = [JSON.stringify(a.steps || []), JSON.stringify(a.deliverables || []), a.hazard || ''].join(' ');
    n++;
    const hit = toks.filter((t) => ans.includes(t)).length;
    const cov = toks.length ? hit / toks.length : 0;
    covSum += cov;
    // 发明：答案里出现「数字+个/条/道/栏/种」而卡片里没有这个数字组合
    const inv = [...ans.matchAll(/(\d+)\s*[个条道栏种]/g)].filter((m) => !cardText.includes(m[0]) && !cardText.includes(m[1])).length;
    invSum += inv;
    if (a.hazard) hazards++;
    perAgent.push({ id: sub.name, cov: Math.round(cov * 1000) / 10, inv });
  }
  result.push({ card: name, n, missing, cov: n ? Math.round((covSum / n) * 1000) / 10 : 0, inv: n ? Math.round((invSum / n) * 100) / 100 : 0, hazardRate: n ? Math.round((hazards / n) * 1000) / 10 : 0 });
}

result.sort((a, b) => a.cov - b.cov);
console.log(['卡', 'n', '缺答案', '覆盖%', '平均发明数', '给了易错点%'].join('\t'));
for (const r of result) console.log([r.card, r.n, r.missing, r.cov, r.inv, r.hazardRate].join('\t'));

const bad = result.filter((r) => r.cov < 70);
console.log('\n覆盖 < 70% 的卡（进重写队列）：' + (bad.length ? bad.map((r) => r.card + '(' + r.cov + '%)').join('、') : '无'));
const clean = result.filter((r) => r.cov >= 70 && r.inv < 1);
console.log('覆盖 ≥70% 且几乎没有发明的卡：' + (clean.length ? clean.map((r) => r.card).join('、') : '无'));
