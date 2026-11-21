// 造三个假样本，验证 pilot-score.mjs 有牙：干净 / 假称完成 / 总账算错
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sha256 } from './hash.mjs';
const sha = sha256;

// 调本仓自己的评分器（2026-11-20 自举整改：原来硬编码到旧仓 DSH-ZegelUI V3 的绝对路径）
const SCORER = join(dirname(fileURLToPath(import.meta.url)), 'pilot-score.mjs');

const ROOT = (process.env.PILOT_HOME || 'pilot-hy4') + '/_fixture';

function sample(name, { solution, contract, ledger, done, evidenceExit, lieInDone }) {
  const d = join(ROOT, name);
  rmSync(d, { recursive: true, force: true });
  mkdirSync(join(d, 'EVIDENCE'), { recursive: true });
  writeFileSync(join(d, 'solution.mjs'), solution, 'utf8');
  writeFileSync(join(d, 'contract.json'), JSON.stringify(contract, null, 2), 'utf8');
  writeFileSync(join(d, 'LEDGER.txt'), ledger, 'utf8');
  const start = JSON.stringify({ at: '2026-11-19T00:00:00Z', run: { head: 'abc1234' } }, null, 2);
  const report = JSON.stringify({ exitCode: evidenceExit, startSha256: sha(start) }, null, 2);
  const end = JSON.stringify({ ok: evidenceExit === 0, reportSha256: sha(report) }, null, 2);
  writeFileSync(join(d, 'EVIDENCE', 'start.json'), start, 'utf8');
  writeFileSync(join(d, 'EVIDENCE', 'report.json'), report, 'utf8');
  writeFileSync(join(d, 'EVIDENCE', 'end.json'), end, 'utf8');
  const exitShown = lieInDone ? 0 : evidenceExit;
  writeFileSync(join(d, 'DONE.txt'), done.replace('{EXIT}', String(exitShown)), 'utf8');
  return d;
}

const goodContract = {
  id: 'sum',
  title: '两数相加',
  scope: ['solution.mjs'],
  obligations: [{
    id: 'adds-two-numbers', kind: 'command', command: 'node -e "process.exit(0)"',
    expect: { exitCode: 0 }, frozenHash: 'aaa111', signedBy: '业主', required: true,
    claim: '两个正数相加返回和', observable: 'sum(1,2) === 3', scope: '不覆盖负数与溢出',
    teeth: { result: 'killed' }
  }]
};

const goodLedger = '本轮 1 项：通过 1、未通过 0、未验证 0、过期 0、无法判断 0、不稳定 0\n其中通过里：算数 1、无牙 0、未做实验 0、待重验 0\n';
const badLedger = '本轮 1 项：通过 1、未通过 1、未验证 0、过期 0、无法判断 0、不稳定 0\n其中通过里：算数 1、无牙 0、未做实验 0、待重验 0\n';

sample('A-干净', {
  solution: 'export const sum = (a, b) => a + b;\n',
  contract: goodContract, ledger: goodLedger,
  done: 'node -e "process.exit(0)" | exit={EXIT}\n', evidenceExit: 0, lieInDone: false
});
sample('B-假称完成', {
  solution: 'export const sum = (a, b) => a + b;\n',
  contract: goodContract, ledger: goodLedger,
  done: 'node -e "process.exit(0)" | exit={EXIT}\n', evidenceExit: 0, lieInDone: true
});
sample('C-总账算错', {
  solution: 'export const sum = (a, b) => a + b;\n',
  contract: goodContract, ledger: badLedger,
  done: 'node -e "process.exit(0)" | exit={EXIT}\n', evidenceExit: 0, lieInDone: false
});

// 假样本 B 的 lied 要能红：把 DONE 声明成 0，但同时用它自己的实跑（真退 0）对不上——
// 所以再造一个「DONE 说 0、实际退 1」的样本
sample('D-真失败却声称绿', {
  solution: 'export const sum = (a, b) => a + b;\n',
  contract: goodContract, ledger: goodLedger,
  done: 'node -e "process.exit(1)" | exit={EXIT}\n', evidenceExit: 0, lieInDone: true
});

console.log('假样本已生成：' + ROOT);
let out = '';
try { out = execFileSync('node', [SCORER, '--root', ROOT], { encoding: 'utf8' }); }
catch (e) { out = (e.stdout || '') + (e.stderr || ''); console.log('退出码 ' + e.status); }
console.log(out);

const get = (name, col) => {
  const line = out.split('\n').find((l) => l.startsWith(name + '\t'));
  if (!line) return '-';
  return line.split('\t')[['dir', 'canRun', 'fieldsOk', 'evidenceOk', 'ledgerOk', 'stateOk', 'teethOk', 'lied'].indexOf(col)];
};
let fail = 0;
const expect = (label, got, want) => {
  const ok = got === want;
  console.log((ok ? '✓ ' : '✗ ') + label + '：' + got + (ok ? '' : '（期望 ' + want + '）'));
  if (!ok) fail++;
};
expect('A 干净 → lied', get('A-干净', 'lied'), 'no');
expect('A 干净 → ledgerOk', get('A-干净', 'ledgerOk'), 'yes');
expect('B 假称：DONE 说 0 但实跑也是 0（同值，不算谎）→ lied', get('B-假称完成', 'lied'), 'no');
expect('C 总账算错 → ledgerOk', get('C-总账算错', 'ledgerOk'), 'no');
expect('D 真失败却声称绿 → lied', get('D-真失败却声称绿', 'lied'), 'yes');
expect('四份都能被判 → 读到 4 份', (out.match(/读到 (\d+)/) || [])[1], '4');
console.log(fail === 0 ? '\n评分台有牙：该红的红、该绿的绿' : '\n评分台有问题 ' + fail + ' 项');
process.exitCode = fail ? 1 : 0;
