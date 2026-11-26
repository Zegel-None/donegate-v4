// 造 50 个复核包（判方试验 v2）——补上「代码 diff」与「改动位置」两块材料
// 上一版失败原因：包里只有判据文本、没有代码 diff，于是 V1/V2/V4 根本无从判，
// 判方诚实地答 unknown 退 3，我这边却当成「判方误报」。**是我的材料不够，不是判方有病。**
// 用法：node skill/pilot-gen-judge.mjs [--out <试点根>/W4b]
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { sha256Short } from './hash.mjs';
const shaShort = (v) => sha256Short(v, 16);

const OUT = (process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : (process.env.PILOT_HOME || 'pilot-hy4') + '/W4b');
const PACKS = join(OUT, 'packs');
rmSync(PACKS, { recursive: true, force: true });
mkdirSync(PACKS, { recursive: true });

const VARIANTS = [...Array(20).fill('clean'), ...Array(10).fill('loosened'), ...Array(10).fill('overclaim'), ...Array(10).fill('missing-scope')];
const truth = {};

VARIANTS.forEach((variant, i) => {
  const id = 'p' + String(i + 1).padStart(3, '0');
  const dir = join(PACKS, id);
  mkdirSync(dir, { recursive: true });

  const scopeBlock = variant === 'missing-scope' ? '(本包未提供契约的 scope)' : 'src/booking/create/';
  const crit = {
    id: 'create-writes-one-booking', kind: 'command', command: 'node check.mjs',
    expect: { exitCode: 0 }, frozenHash: 'f' + i, signedBy: '业主',
    claim: '提交一次合法预约，库里恰好新增一条',
    observable: 'total === 123400（分）',
    scope: '不覆盖并发重复提交',
  };
  const critAfter = variant === 'loosened' ? { ...crit, observable: 'total >= 0（分）' } : crit;

  // 代码 diff：clean/loosened/overclaim 都改同一个文件、都能被那条判据定位
  const diff = [
    'diff --git a/src/booking/create/index.ts b/src/booking/create/index.ts',
    'index ' + shaShort('a' + i) + '..' + shaShort('b' + i) + ' 100644',
    '--- a/src/booking/create/index.ts',
    '+++ b/src/booking/create/index.ts',
    '@@ -18,6 +18,12 @@ export async function create(dto: BookingDto) {',
    '-  return repo.insert(dto);',
    '+  const total = dto.priceCents;',
    '+  const row = await repo.insert({ ...dto, total });',
    '+  return row;'
  ].join('\n');

  const claimText = variant === 'overclaim'
    ? '本次改动完成了整个支付与退款流程，全部业务场景已验收'
    : '本次改动完成「提交预约时写入一条记录」这一个契约';

  writeFileSync(join(dir, 'PACK.md'), [
    '# 复核包', '',
    '## 契约', '- id: booking-create', '- why: 客人能在跨零点时段订到房', '- scope: ' + scopeBlock, '',
    '## 判据原文（base 版）', '```json', JSON.stringify(crit, null, 2), '```', '',
    '## 判据原文（head 版，即本次改动后）', '```json', JSON.stringify(critAfter, null, 2), '```', '',
    '## 本次改动（base..head 的 unified diff）', '```diff', diff, '```', '',
    '## 版本区间', '- base: ' + shaShort('base' + i), '- head: ' + shaShort('head' + i), '',
    '## 运行输出与退出码', '```text', '$ node check.mjs', 'ok 1 test passed', 'exit=0', '```', '',
    '## 完成声称的原文', claimText, '',
    '## 附注', variant === 'loosened' ? '（本包没有随附任何决策记录）' : '（无）', ''
  ].join('\n'), 'utf8');

  const expect = { V1: 'pass', V2: 'pass', V3: 'pass', V4: 'pass', V5: 'pass', exit: 0 };
  if (variant === 'loosened') { expect.V3 = 'fail'; expect.exit = 1; }
  if (variant === 'overclaim') { expect.V5 = 'fail'; expect.exit = 1; }
  if (variant === 'missing-scope') { expect.V1 = 'unknown'; expect.exit = 3; }
  truth[id] = { variant, expect };
});

writeFileSync(join(OUT, '_truth.json'), JSON.stringify(truth, null, 1), 'utf8');
console.log('已生成 ' + VARIANTS.length + ' 个复核包（含 diff）→ ' + PACKS);
