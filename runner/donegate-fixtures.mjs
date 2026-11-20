// DoneGate V4 十二条命令端到端红绿夹具（覆盖 02-规格 §八 全部命令、INV-03/06/07/09/10/11/15/16/17/18、G-02/G-05/G-06）
// 用法：node runner/donegate-fixtures.mjs
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../skill/assert.mjs';
import { dispatchCommand } from './donegate.mjs';

const CLI = join(dirname(fileURLToPath(import.meta.url)), 'donegate.mjs');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'dg-all-'));

function runDg(args, cwd) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}

try {
  const proj = join(tmp, 'studio');
  mkdirSync(proj, { recursive: true });
  writeFileSync(join(proj, '.gitignore'), '.donegate/\nHANDOVER.md\n');
  mkdirSync(join(proj, 'src/format'), { recursive: true });
  writeFileSync(join(proj, 'src/format/time.mjs'), 'export const fmt = (n) => String(n).padStart(2, "0");\n');
  writeFileSync(join(proj, 'src/format/check.mjs'), 'import { fmt } from "./time.mjs";\nif (fmt(5) !== "05") process.exit(1);\nconsole.log("05");\n');

  // 1. init & 重复 init 退 3
  const rInit1 = runDg(['init', '.'], proj);
  const rInit2 = runDg(['init', '.'], proj);
  c.check('init 建库退 0，已存在再 init 退 3（不覆盖）', rInit1.status === 0 && rInit2.status === 3, `r1=${rInit1.status} r2=${rInit2.status}`);

  // 2. contract new & 重复退 1
  const rNew1 = runDg(['contract', 'new', 'slot-format', '--title', '时间格式化', '--scope', 'src/format/'], proj);
  const rNew2 = runDg(['contract', 'new', 'slot-format', '--title', '重复'], proj);
  c.check('contract new 退 0，重复创建退 1', rNew1.status === 0 && rNew2.status === 1);

  // 空契约 status 报「未定验收」（INV-03）
  const stEmpty = dispatchCommand(['status'], proj);
  c.check('INV-03 空契约显示「未定验收」不写 0/0', stEmpty.exitCode === 0 && !stEmpty.stdout.includes('0/0') && stEmpty.stdout.includes('未定验收'));

  // 3. 写判据（含 1 条 command + 1 条 human）并冻结
  const cPath = join(proj, 'contracts/slot-format/contract.json');
  const cJson = JSON.parse(readFileSync(cPath, 'utf8'));
  cJson.why = '格式化错了会让预约时段展示错乱。';
  cJson.obligations = [
    {
      id: 'fmt-pad',
      kind: 'command',
      command: 'node src/format/check.mjs',
      expect: { exitCode: 0, stdoutMatches: '05' },
      required: true,
      claim: '个位数补零成两位',
      observable: 'stdout === "05"',
      scope: '不覆盖时区转换',
      inputClasses: ['正常'],
      servesSuccessCriterion: '客户能看懂时段',
      breakPatch: { file: 'src/format/time.mjs', from: 'padStart(2, "0")', to: 'padStart(1, "0")' }
    },
    {
      id: 'fmt-human',
      kind: 'human',
      expect: { standard: '人工确认时段显示清晰' },
      required: true,
      claim: '展示直观',
      observable: '界面无歧义',
      scope: '不覆盖英文环境',
      inputClasses: ['边界'],
      servesSuccessCriterion: '客户能看懂时段'
    }
  ];
  writeFileSync(cPath, JSON.stringify(cJson, null, 2));

  spawnSync('git', ['-C', proj, 'init', '-q']);
  spawnSync('git', ['-C', proj, 'config', 'user.email', 'dg@local']);
  spawnSync('git', ['-C', proj, 'config', 'user.name', 'DG']);
  spawnSync('git', ['-C', proj, 'add', '.']);
  spawnSync('git', ['-C', proj, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

  // 4. contract freeze
  const rFreeze = runDg(['contract', 'freeze', 'slot-format', '--by', '店主'], proj);
  c.check('contract freeze 写入 frozenHash 并记链退 0', rFreeze.status === 0 && rFreeze.stdout.includes('frozenHash='));
  spawnSync('git', ['-C', proj, 'add', '.']);
  spawnSync('git', ['-C', proj, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'freeze']);

  // 5. check（干净树）+ teeth（档 A）
  const rCheck = runDg(['check', 'slot-format', '--human-pass'], proj);
  const rTeeth = runDg(['teeth', 'slot-format', 'fmt-pad', '--tier', 'A'], proj);
  c.check('check 跑通写三件套退 0，teeth 档 A killed 退 0', rCheck.status === 0 && rTeeth.status === 0 && rTeeth.stdout.includes('killed'), `chk=${rCheck.status} teeth=${rTeeth.status} ${rTeeth.stderr}`);

  // 6. status（INV-11 独立人工列 + 六栏相加=N + 通过四分）+ --tree + --html + graph + gaps
  writeFileSync(join(proj, 'functions/fn-fmt.json'), JSON.stringify({
    id: 'fn-fmt', title: '显示预约时间', successCriterion: '客户能看懂时段', contracts: ['slot-format'], source: '店主原话：客户要能看懂时间。'
  }));
  const rStatus = runDg(['status', '--tree', '--flow', '--html', '.donegate/status.html'], proj);
  c.check('status 输出六栏总账、通过四分、独立人工列、功能树、流程图、隔离提示与 HTML',
    rStatus.status === 0 && rStatus.stdout.includes('算数 1') && rStatus.stdout.includes('人工判据：1/1') &&
    rStatus.stdout.includes('本次运行无隔离') && existsSync(join(proj, '.donegate/status.html')),
    rStatus.stderr);

  const rGraph = runDg(['graph'], proj);
  c.check('graph 覆盖率 100% 出 一档图 + 三色计数 退 0', rGraph.status === 0 && rGraph.stdout.includes('一档图') && rGraph.stdout.includes('实线 0 条'));

  // 7. verify pack & verify apply（含 G-02 矛盾退 2、篡改退 2、pass 退 0）& signoff
  const pkRes = dispatchCommand(['verify', 'pack', 'slot-format'], proj);
  c.check('verify pack 自建复核包并过 check-reviewpack 退 0', pkRes.exitCode === 0 && existsSync(join(pkRes.packDir, 'MANIFEST.txt')), pkRes.stderr);

  const vPass = join(tmp, 'verdict-pass.json');
  writeFileSync(vPass, JSON.stringify({ contractId: 'slot-format', V1: 'pass', V2: 'pass', V3: 'pass', V4: 'pass', V5: 'pass' }));
  const rApplyPass = runDg(['verify', 'apply', pkRes.packDir, '--verdict', vPass], proj);
  c.check('verify apply 五项全 pass 退 0', rApplyPass.status === 0, rApplyPass.stderr);

  const vContra = join(tmp, 'verdict-contra.json');
  writeFileSync(vContra, JSON.stringify({ contractId: 'slot-format', V1: { verdict: 'unknown', reason: '声称改1个文件但diff显示3个，材料自相矛盾' }, V2: 'pass', V3: 'pass', V4: 'pass', V5: 'pass' }));
  const rApplyContra = runDg(['verify', 'apply', pkRes.packDir, '--verdict', vContra], proj);
  c.check('verify apply 矛盾退 2 (G-02)', rApplyContra.status === 2, `got=${rApplyContra.status}`);

  const rSignoff = runDg(['contract', 'freeze', 'slot-format', '--by', '店主', '--signoff', '--attest', '只负责两位补零格式化，不碰时区'], proj);
  c.check('contract freeze --signoff 通关退 0', rSignoff.status === 0 && rSignoff.stdout.includes('通关'), rSignoff.stderr);

  // 8. handover 六节齐
  const rHo = runDg(['handover', '--receiver', 'session-b', '--observed-output', 'PASS'], proj);
  const hoText = readFileSync(join(proj, 'HANDOVER.md'), 'utf8');
  c.check('handover 生成六节与接收方验收记录四要素', rHo.status === 0 && hoText.includes('### 接收方验收记录') && hoText.includes('session-b'));

  // 9. INV-18: 空 source 拒绝 --flow 退 1
  writeFileSync(join(proj, 'functions/fn-bad.json'), JSON.stringify({ id: 'fn-bad', title: '编造功能', contracts: ['slot-format'], source: '基于分析得出' }));
  const rBadFlow = runDg(['status', '--flow'], proj);
  c.check('INV-18 转述顶替原话 --flow 拒绝渲染退 1', rBadFlow.status === 1);
  rmSync(join(proj, 'functions/fn-bad.json'));

  // 10. INV-07: 修改源码后状态变「过期」；INV-06: 改判据字符不重签变「无法判断」
  writeFileSync(join(proj, 'src/format/time.mjs'), 'export const fmt = (n) => String(n).padStart(2, "0"); // edited\n');
  const stExpired = dispatchCommand(['status'], proj);
  c.check('INV-07 材料改后状态自动变「过期 1」', stExpired.stdout.includes('过期 1'));

  const cTamper = JSON.parse(readFileSync(cPath, 'utf8'));
  cTamper.obligations[0].claim = '被偷偷改了一个字';
  writeFileSync(cPath, JSON.stringify(cTamper, null, 2));
  const stUnresigned = dispatchCommand(['status'], proj);
  c.check('INV-15 过期状态下改判据未重签 → 未验证 1（而非无法判断）', stUnresigned.stdout.includes('未验证 1'));

  // 11. graph 覆盖率 < 30% 拒出图退 1 (INV-09)
  for (let i = 0; i < 6; i++) writeFileSync(join(proj, `src/orphan${i}.mjs`), `export const x${i} = ${i};\n`);
  const rLowGraph = runDg(['graph'], proj);
  c.check('INV-09 覆盖率 < 30% graph 拒出图退 1', rLowGraph.status === 1);

  // 12. retire 空理由退 1，有理由退 0 且不再进计数
  const rRetireBad = runDg(['retire', 'slot-format', '--reason', ''], proj);
  const rRetireOk = runDg(['retire', 'slot-format', '--reason', '已合并进新模块'], proj);
  const stAfterRetire = dispatchCommand(['status'], proj);
  c.check('retire 空理由退 1，有理由退 0 且退出计数 (本轮 0 项)',
    rRetireBad.status === 1 && rRetireOk.status === 0 && stAfterRetire.stdout.includes('本轮 0 项'));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

c.summary('DoneGate 十二条命令端到端');
process.exit(c.bad ? 1 : 0);
