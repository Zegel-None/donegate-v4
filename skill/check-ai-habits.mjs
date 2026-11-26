#!/usr/bin/env node
// 防 AI 惯犯六项门禁（H1–H6）：专门拦截扩写 AI 反复出现的六类偷懒/失真错误
//
// 守哪六类惯犯模式：
//   H1 · 交接单净仓失真：删了 .donegate/ 却在 HANDOFF.md 写旧内存里的「通过 17 / 未验证 0」
//   H2 · 靠 --skip-gates 掩盖正式链路死胡同 + 改判据重签冒用旧绿灯 + 写方/AI 自签 G-10 + 自举契约缺类/坏 breakPatch
//   H3 · 跨文档计数与必红样本声称漂移：加了契约忘改 functions/README.md，或决策记录声称必红数与脚本不符
//   H4 · 适配器负样本裸状态码假绿：verify.mjs 只测 status === 3/2 不验 stderr 原因
//   H5 · 淘汰台账虚报与棘轮松动：给未接线 advisory 砖填 actionsChanged > 0 架空三批淘汰制，或调高 SURVIVED_MAX
//   H6 · 旧路径与入口人格分裂：混入 .node-contract/adapters 旧路径，或 SKILL.md 自称「没有运行器 / 节点契约」
//
// 用法：
//   node skill/check-ai-habits.mjs [--root <目录>]    审当前仓库（并跑 H2 引擎防伪闭环）
//   node skill/check-ai-habits.mjs --red-self-test    先审当前仓库，再构造 H1–H6 六组合成坏样本验证每条必红
// 退出码（§八 四值）：0 全过 / 1 检出违例或必红自检未红 / 3 根目录不存在
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dispatchCommand } from '../runner/donegate.mjs';
import { evaluateGate0 } from '../runner/core/contract.mjs';
import { readJsonStrict } from './io.mjs';
import { sha256 } from './hash.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const CN_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

// ── H1：交接单净仓实测对齐 ──
export function auditH1HandoffCleanClone(root) {
  const hoPath = join(root, 'HANDOFF.md');
  const cDir = join(root, 'contracts');
  if (!existsSync(hoPath) || !existsSync(cDir)) return { skip: true, fails: [] };

  const fails = [];
  const ho = readFileSync(hoPath, 'utf8');
  const tmp = mkdtempSync(join(tmpdir(), 'dg-h1-clean-'));
  try {
    for (const item of ['INTENT.md', 'CONSTRAINTS.md', 'thresholds.json', 'contracts', 'functions', 'decisions', 'runner', 'skill', 'tools', 'adapters.registry.json', 'ledger.json', 'batches.jsonl']) {
      const src = join(root, item);
      if (existsSync(src)) cpSync(src, join(tmp, item), { recursive: true });
    }
    const stRes = dispatchCommand(['status'], tmp);
    const gapsRes = dispatchCommand(['gaps'], tmp);
    if (stRes.exitCode !== 0) {
      fails.push(`H1 净仓运行 donegate status 异常（exit=${stRes.exitCode}）：${stRes.stderr || stRes.stdout}`);
      return { skip: false, fails };
    }
    const led = stRes.status.ledger;
    const gapCount = gapsRes.gaps ? gapsRes.gaps.length : -1;

    const stClaim = ho.match(/status[^\n]*期望[^\n]*本轮\s*(\d+)\s*项：通过\s*(\d+)、未通过\s*(\d+)、未验证\s*(\d+)/);
    if (!stClaim) {
      fails.push('H1 HANDOFF.md 缺少可机读的净仓 status 期望句（格式：期望「本轮 N 项：通过 A、未通过 C、未验证 D」）');
    } else {
      const [, cN, cA, cC, cD] = stClaim.map(Number);
      if (cN !== led.N || cA !== led.A || cC !== led.C || cD !== led.D) {
        fails.push(`H1 HANDOFF.md 净仓 status 读数失真：声称「本轮 ${cN} 项：通过 ${cA}、未通过 ${cC}、未验证 ${cD}」，净仓实算为「本轮 ${led.N} 项：通过 ${led.A}、未通过 ${led.C}、未验证 ${led.D}」`);
      }
    }

    const gapClaim = ho.match(/gaps[^\n]*期望[^\n]*?(\d+)\s*条/);
    if (!gapClaim) {
      fails.push('H1 HANDOFF.md 缺少可机读的净仓 gaps 条数期望（格式：期望 ... N 条）');
    } else if (Number(gapClaim[1]) !== gapCount) {
      fails.push(`H1 HANDOFF.md 净仓 gaps 条数失真：声称 ${gapClaim[1]} 条，净仓实算 ${gapCount} 条`);
    }

    const escPath = join(root, 'skill', 'check-escapes.mjs');
    if (existsSync(escPath)) {
      const escTxt = readFileSync(escPath, 'utf8');
      const blk = escTxt.match(/const suites = \[([\s\S]*?)\n  \];/);
      const actualSuites = blk ? (blk[1].match(/^\s*\['/gm) || []).length : null;
      const scClaim = ho.match(/--self-check\s+#\s*期望\s*(\d+)\s*项/);
      if (actualSuites !== null && scClaim && Number(scClaim[1]) !== actualSuites) {
        fails.push(`H1 HANDOFF.md 自检项数过期：声称 ${scClaim[1]} 项，check-escapes.mjs 实际 ${actualSuites} 项`);
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return { skip: false, fails };
}

// ── H2：无 --skip-gates 全链路闭环 + criteriaHash 防伪 + G-10 拒自签 + 本仓契约预检 ──
function cahH2SeedTempRepo(tmp) {
  dispatchCommand(['init', '.'], tmp);
  writeFileSync(join(tmp, '.gitignore'), '.donegate/\nHANDOVER.md\n');
  writeFileSync(join(tmp, 'INTENT.md'), [
    '# 项目意图', '',
    '## 为什么做', '验证无跳门全链路闭环。', '',
    '## 服务谁', '独立维护长周期项目的工程师。', '',
    '## 什么算成功', '- 核心计算模块输出准确且可复核。', '',
    '## 明确不做什么', '- 不做自动代码生成。', '',
    '冒烟命令：node -e "process.exit(0)"', ''
  ].join('\n'));
  mkdirSync(join(tmp, 'src'), { recursive: true });
  writeFileSync(join(tmp, 'src/calc.mjs'), 'export const double = (n) => n * 2;\n');
  for (const cid of ['c1', 'c2', 'c3', 'c4']) {
    dispatchCommand(['contract', 'new', cid, '--title', `模块${cid}`, '--scope', 'src/calc.mjs'], tmp);
  }
  const c1Path = join(tmp, 'contracts/c1/contract.json');
  const c1 = JSON.parse(readFileSync(c1Path, 'utf8'));
  c1.why = '核心乘二逻辑';
  c1.obligations = [
    {
      id: 'ob-norm', kind: 'command',
      command: 'node -e "import(\'./src/calc.mjs\').then(m=>process.exit(m.double(3)===6?0:1))"',
      expect: { exitCode: 0 }, required: true, claim: '正数乘二正确', observable: 'exit 0',
      scope: '不覆盖大整数溢出', inputClasses: ['正常'], spansContracts: ['c1', 'c2'],
      servesSuccessCriterion: '核心计算模块输出准确且可复核。',
      breakPatch: { file: 'src/calc.mjs', from: 'n * 2', to: 'n * 3' }
    },
    {
      id: 'ob-edge', kind: 'command',
      command: 'node -e "import(\'./src/calc.mjs\').then(m=>process.exit(m.double(0)===0?0:1))"',
      expect: { exitCode: 0 }, required: true, claim: '零边界乘二仍为零', observable: 'exit 0',
      scope: '只测零输入', inputClasses: ['边界'],
      servesSuccessCriterion: '核心计算模块输出准确且可复核。',
      breakPatch: { file: 'src/calc.mjs', from: 'n * 2', to: 'n + 1' }
    },
    {
      id: 'ob-err', kind: 'command',
      command: 'node -e "import(\'./src/calc.mjs\').then(m=>process.exit(Number.isNaN(m.double(NaN))?0:1))"',
      expect: { exitCode: 0 }, required: true, claim: '非法 NaN 输入保持 NaN', observable: 'exit 0',
      scope: '只测 NaN 传播', inputClasses: ['异常'],
      servesSuccessCriterion: '核心计算模块输出准确且可复核。',
      breakPatch: { file: 'src/calc.mjs', from: 'n * 2', to: '0' }
    }
  ];
  writeFileSync(c1Path, JSON.stringify(c1, null, 2));
  return c1Path;
}

function cahH2RunLifecycleProbe(fails) {
  const tmp = mkdtempSync(join(tmpdir(), 'dg-h2-life-'));
  const git = (args) => spawnSync('git', ['-C', tmp, ...args], { encoding: 'utf8' });
  try {
    const c1Path = cahH2SeedTempRepo(tmp);
    // G-10：写方自己或 AI 代签必须被拒
    if (dispatchCommand(['contract', 'freeze', 'c1', '--by', '自己'], tmp).exitCode === 0) {
      fails.push('H2 G-10 失守：--by 自己 竟然被允许签字冻结');
    }
    if (dispatchCommand(['contract', 'freeze', 'c1', '--by', 'deepseek'], tmp).exitCode === 0) {
      fails.push('H2 G-10 失守：--by deepseek 竟然被允许签字冻结');
    }

    // 门 0.2：有决策记录但缺哈希必须被拒
    writeFileSync(join(tmp, 'decisions/2026-11-21-bad.md'), '# 无哈希决策\n');
    git(['init', '-q']);
    git(['config', 'user.email', 'h2@local']);
    git(['config', 'user.name', 'H2']);
    expect0(dispatchCommand(['contract', 'freeze', 'c1', '--by', '业主'], tmp), 'freeze c1', fails);
    git(['add', '.']);
    git(['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

    const rNoHash = dispatchCommand(['check', 'c1'], tmp);
    if (rNoHash.exitCode !== 1 || !/0\.2/.test(rNoHash.stderr || '')) {
      fails.push(`H2 门 0.2 未拦住缺哈希决策记录（exit=${rNoHash.exitCode}）`);
    }

    // 写入含当前 INTENT 哈希的新决策记录 → 跑 teeth → 提交 → 不带 --skip-gates 跑 check 必须全绿
    const hInt = sha256(readFileSync(join(tmp, 'INTENT.md'))).slice(0, 12);
    writeFileSync(join(tmp, 'decisions/2026-11-21-z-ok.md'), `# 记入意图哈希 ${hInt}\n`);
    for (const oid of ['ob-norm', 'ob-edge', 'ob-err']) {
      expect0(dispatchCommand(['teeth', 'c1', oid, '--tier', 'A'], tmp), `teeth ${oid}`, fails);
    }
    git(['add', '.']);
    git(['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'teeth done']);

    const rRealCheck = dispatchCommand(['check', 'c1'], tmp);
    if (rRealCheck.exitCode !== 0) {
      fails.push(`H2 无 --skip-gates 正式 check 失败（exit=${rRealCheck.exitCode}）：${rRealCheck.stderr || rRealCheck.stdout}`);
    }
    const stA1 = dispatchCommand(['status'], tmp);
    if (!stA1.stdout.includes('算数 3')) {
      fails.push(`H2 正式走通 freeze+teeth+check 后未升为「算数 3」：${stA1.stdout}`);
    }

    // P0-A 防伪测试：将判据改严并重新 freeze，但故意不重跑 check → 旧绿灯证据必须立刻失效变「过期」，绝不许继续算「通过」！
    const c1Mod = JSON.parse(readFileSync(c1Path, 'utf8'));
    c1Mod.obligations[0].command = 'node -e "process.exit(1)"';
    c1Mod.obligations[0].claim = '被改严的新判据';
    writeFileSync(c1Path, JSON.stringify(c1Mod, null, 2));
    expect0(dispatchCommand(['contract', 'freeze', 'c1', '--by', '业主'], tmp), 're-freeze c1', fails);
    git(['add', '.']);
    git(['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 're-freeze stricter']);
    const stAfterRefreeze = dispatchCommand(['status'], tmp);
    if (!/过期\s+[1-9]/.test(stAfterRefreeze.stdout) || !stAfterRefreeze.stdout.includes('通过 0')) {
      fails.push(`H2 criteriaHash 防伪洞复发：改判据重签后旧绿灯未标过期！实际输出：${stAfterRefreeze.stdout}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function cahH2AuditBreakPatch(root, cid, o, fails) {
  if (o.kind !== 'command') return;
  if (!o.breakPatch || !o.breakPatch.file || o.breakPatch.from === undefined || o.breakPatch.to === undefined) {
    fails.push(`H2 本仓判据 ${cid}/${o.id} 缺少 breakPatch（业主冻结后无法跑档 A teeth）`);
    return;
  }
  const bpAbs = resolve(root, o.breakPatch.file);
  if (!existsSync(bpAbs)) {
    fails.push(`H2 本仓判据 ${cid}/${o.id} breakPatch 目标文件不存在：${o.breakPatch.file}`);
  } else if (!readFileSync(bpAbs, 'utf8').includes(o.breakPatch.from)) {
    fails.push(`H2 本仓判据 ${cid}/${o.id} breakPatch.from 在 ${o.breakPatch.file} 中未命中`);
  }
}

function cahH2AuditSingleContract(root, cid, intentTxt, knownIds, fails) {
  const r = readJsonStrict(join(root, 'contracts', cid, 'contract.json'));
  if (!r.ok || !r.value || r.value.retired) return false;
  const obs = Array.isArray(r.value.obligations) ? r.value.obligations : [];
  const cls = new Set(obs.flatMap((o) => (Array.isArray(o.inputClasses) ? o.inputClasses : [])));
  for (const need of ['正常', '边界', '异常']) {
    if (!cls.has(need)) fails.push(`H2 本仓契约 ${cid} 缺少「${need}」输入类别判据（业主冻结后将撞门 2.4）`);
  }
  let hasCross = false;
  for (const o of obs) {
    if (Array.isArray(o.spansContracts) && o.spansContracts.length >= 2 && o.spansContracts.every((x) => knownIds.has(x))) {
      hasCross = true;
    }
    if (!o.servesSuccessCriterion || !intentTxt.includes(o.servesSuccessCriterion)) {
      fails.push(`H2 本仓判据 ${cid}/${o.id} 的 servesSuccessCriterion 未在 INTENT.md 命中`);
    }
    cahH2AuditBreakPatch(root, cid, o, fails);
  }
  return hasCross;
}

function cahH2AuditSelfHostContracts(root, fails) {
  const g0 = evaluateGate0(root, null, []);
  if (!g0.ok) fails.push(`H2 本仓门 0 未就绪：${g0.fails.join('；')}`);
  const intentTxt = existsSync(join(root, 'INTENT.md')) ? readFileSync(join(root, 'INTENT.md'), 'utf8') : '';
  const cDirs = readdirSync(join(root, 'contracts'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  const knownIds = new Set(cDirs);
  let hasCross = false;
  for (const cid of cDirs) {
    if (cahH2AuditSingleContract(root, cid, intentTxt, knownIds, fails)) hasCross = true;
  }
  if (cDirs.length >= 2 && !hasCross) {
    fails.push('H2 本仓已有 ≥2 个契约但没有任何有效 spansContracts 跨契约判据（将撞门 2.6）');
  }
}

export function auditH2LifecycleAndSelfHost(root) {
  const fails = [];
  // 2A. 构造临时 T1c 四契约仓库，不传 --skip-gates 真跑完整闭环与防伪拦截
  cahH2RunLifecycleProbe(fails);
  // 2B. 若 root 含自举 contracts/，预检本仓门 0 与五契约准入就绪度（不替业主签字，但核对哈希/三类输入/spansContracts/breakPatch）
  if (existsSync(join(root, 'contracts'))) cahH2AuditSelfHostContracts(root, fails);
  return { fails };
}

function expect0(res, label, fails) {
  if (res.exitCode !== 0) fails.push(`H2 内部步骤 ${label} 失败：${res.stderr || res.stdout}`);
}

// ── H3：跨文档计数与必红样本断言对齐 ──
function cahH3CollectActiveContracts(cDir) {
  const contractIds = [];
  let totalObs = 0;
  for (const e of readdirSync(cDir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const r = readJsonStrict(join(cDir, e.name, 'contract.json'));
    if (r.ok && r.value && !r.value.retired) {
      contractIds.push(r.value.id);
      totalObs += Array.isArray(r.value.obligations) ? r.value.obligations.length : 0;
    }
  }
  return { contractIds, totalObs };
}

function cahH3AuditFunctionsAndHandoff(root, contractIds, totalObs, fails) {
  // 3A. functions/README.md 孤儿契约条数与契约名覆盖
  const fnDir = join(root, 'functions');
  const fnJsonCount = existsSync(fnDir) ? readdirSync(fnDir).filter((f) => f.endsWith('.json')).length : 0;
  const fnReadmePath = join(fnDir, 'README.md');
  if (fnJsonCount === 0 && existsSync(fnReadmePath)) {
    const fnDoc = readFileSync(fnReadmePath, 'utf8');
    const mOrphan = fnDoc.match(/孤儿契约\s*(\d+)\s*条/);
    if (!mOrphan || Number(mOrphan[1]) !== contractIds.length) {
      fails.push(`H3 functions/README.md 孤儿契约数漂移：文档写 ${mOrphan ? mOrphan[1] : '未写'} 条，实际活跃契约 ${contractIds.length} 个`);
    }
    for (const cid of contractIds) {
      if (!fnDoc.includes(`\`${cid}\``)) fails.push(`H3 functions/README.md 遗漏契约 \`${cid}\``);
    }
  }

  // 3B. HANDOFF.md 契约与判据总数对齐
  const hoPath = join(root, 'HANDOFF.md');
  if (!existsSync(hoPath)) return;
  const ho = readFileSync(hoPath, 'utf8');
  const mRow = ho.match(/\|\s*本仓契约\s*\|\s*(\d+)\s*个、共\s*(\d+)\s*条判据/);
  if (mRow && (Number(mRow[1]) !== contractIds.length || Number(mRow[2]) !== totalObs)) {
    fails.push(`H3 HANDOFF.md 契约表漂移：写「${mRow[1]} 个、共 ${mRow[2]} 条」，实际「${contractIds.length} 个、共 ${totalObs} 条」`);
  }
}

function cahH3CollectSupersededDecisions(decFiles, decBodies) {
  const superseded = new Set();
  for (const [, txt] of decBodies) {
    const supLine = (txt.match(/^\*\*取代关系\*\*：(.+)$/m) || [''])[1] || '';
    if (/不取代/.test(supLine)) continue;
    for (const target of decFiles) {
      if (supLine.includes(target)) superseded.add(target);
    }
  }
  return superseded;
}

function cahH3AuditDecisionRedClaims(root, decDir, fails) {
  if (!existsSync(decDir)) return;
  const decFiles = readdirSync(decDir).filter((f) => f.endsWith('.md')).sort();
  const decBodies = new Map(decFiles.map((f) => [f, readFileSync(join(decDir, f), 'utf8')]));
  const superseded = cahH3CollectSupersededDecisions(decFiles, decBodies);
  for (const [fname, txt] of decBodies) {
    if (superseded.has(fname)) continue;
    for (const m of txt.matchAll(/`(check-[a-z0-9-]+\.mjs)`[^。\n]*?自带([一二三四五六七八九十\d]+)个必红样本/g)) {
      const scriptName = m[1];
      const claimedRed = CN_NUM[m[2]] ?? Number(m[2]);
      const sp = join(root, 'skill', scriptName);
      if (!existsSync(sp)) {
        fails.push(`H3 ${fname} 引用不存在的门禁脚本 ${scriptName}`);
        continue;
      }
      const redCalls = (readFileSync(sp, 'utf8').match(/\bt\(\s*['"][^'"]*必红/g) || []).length;
      if (Number.isFinite(claimedRed) && redCalls < claimedRed) {
        fails.push(`H3 ${fname} 声称 ${scriptName} 自带 ${claimedRed} 个必红样本，但脚本内仅检出 ${redCalls} 个必红断言`);
      }
    }
  }
}

const H3_COUNT_DOCS = [
  'AGENTS.md', 'README.md', 'HANDOFF.md', 'docs/public-AGENTS.md',
  'docs/public-README.md', 'skill/adapters/_shared.mjs', 'runner/dsh/autopilot/brick-exec.mjs'
];

function cahH3AuditSingleDocCounts(docRel, dtxt, liveAdpCount, liveAdrCount, fails) {
  if (liveAdpCount !== null) {
    for (const am of dtxt.matchAll(/(\d+)\s*个(?:具体|真实|外部确定性工具|外部开源工具|外部工具)?适配器/g)) {
      if (Number(am[1]) !== liveAdpCount) {
        fails.push(`H3 ${docRel} 适配器数量漂移：写 ${am[1]} 个，adapters.registry.json 实有 ${liveAdpCount} 个`);
      }
    }
  }
  if (liveAdrCount !== null) {
    for (const dm of dtxt.matchAll(/(\d+)\s*篇(?:运行期\s*)?ADR/g)) {
      if (Number(dm[1]) !== liveAdrCount) {
        fails.push(`H3 ${docRel} ADR 篇数漂移：写 ${dm[1]} 篇，decisions/ 实有 ${liveAdrCount} 篇`);
      }
    }
  }
}

function cahH3AuditDocHardcodedCounts(root, decDir, fails) {
  const regDoc = readJsonStrict(join(root, 'adapters.registry.json'));
  const liveAdpCount = Array.isArray(regDoc.value?.adapters) ? regDoc.value.adapters.length : null;
  const liveAdrCount = existsSync(decDir) ? readdirSync(decDir).filter((f) => f.endsWith('.md')).length : null;
  for (const docRel of H3_COUNT_DOCS) {
    const dp = join(root, docRel);
    if (existsSync(dp)) cahH3AuditSingleDocCounts(docRel, readFileSync(dp, 'utf8'), liveAdpCount, liveAdrCount, fails);
  }
}

export function auditH3CrossDocCounts(root) {
  const cDir = join(root, 'contracts');
  if (!existsSync(cDir)) return { skip: true, fails: [] };
  const fails = [];
  const { contractIds, totalObs } = cahH3CollectActiveContracts(cDir);
  cahH3AuditFunctionsAndHandoff(root, contractIds, totalObs, fails);
  const decDir = join(root, 'decisions');
  cahH3AuditDecisionRedClaims(root, decDir, fails);
  cahH3AuditDocHardcodedCounts(root, decDir, fails);
  return { skip: false, fails };
}

// ── H4：适配器负样本「退出码 + stderr 原因」双重断言门 ──
function cahH4StepStringState(ch, st) {
  if (st.escaped) {
    st.escaped = false;
    return true;
  }
  if (ch === '\\') {
    st.escaped = true;
    return true;
  }
  if (st.inStr) {
    if (ch === st.inStr) st.inStr = null;
    return true;
  }
  if (ch === "'" || ch === '"' || ch === '`') {
    st.inStr = ch;
    return true;
  }
  return false;
}

function cahH4FindCheckCallEnd(src, openParenIdx) {
  const st = { inStr: null, escaped: false };
  let depth = 0;
  for (let i = openParenIdx; i < src.length; i++) {
    const ch = src[i];
    if (cahH4StepStringState(ch, st)) continue;
    if (ch === '(') {
      depth++;
    } else if (ch === ')' && --depth === 0) {
      return i;
    }
  }
  return openParenIdx;
}

function cahH4AuditVerifySource(src, rel, fails) {
  let idx = 0;
  while (idx < src.length) {
    const hit = src.indexOf('c.check(', idx);
    if (hit < 0) break;
    const end = cahH4FindCheckCallEnd(src, hit + 7);
    const callExpr = src.slice(hit, end + 1);
    // 拆分顶层逗号参数，检查第 2 个参数（布尔条件表达式）
    const args = splitTopLevelArgs(callExpr.slice('c.check('.length, -1));
    const label = (args[0] || '').trim();
    const cond = (args[1] || '').trim();
    if (/\.status\s*===\s*[23]\b/.test(cond) && !/\.stderr\b/.test(cond)) {
      fails.push(`H4 ${rel} 负样本 ${label} 仅断言了退出码（${cond}），未同时断言 stderr 具体错误原因（缺二进制提前退 3 时会产生假绿）`);
    }
    idx = end + 1;
  }
}

export function auditH4NegativeFixtureAssertions(root) {
  const adpTestDir = join(root, 'tests', 'adapters');
  if (!existsSync(adpTestDir)) return { skip: true, fails: [] };
  const fails = [];

  for (const e of readdirSync(adpTestDir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const vp = join(adpTestDir, e.name, 'verify.mjs');
    if (!existsSync(vp)) continue;
    const src = readFileSync(vp, 'utf8');
    cahH4AuditVerifySource(src, `tests/adapters/${e.name}/verify.mjs`, fails);
  }
  return { skip: false, fails };
}

function splitTopLevelArgs(s) {
  const out = [];
  let cur = '';
  let depth = 0;
  let inStr = null;
  let esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (esc) { cur += ch; esc = false; continue; }
    if (ch === '\\') { cur += ch; esc = true; continue; }
    if (inStr) { cur += ch; if (ch === inStr) inStr = null; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { cur += ch; inStr = ch; continue; }
    if (ch === '(' || ch === '[' || ch === '{') { depth++; cur += ch; continue; }
    if (ch === ')' || ch === ']' || ch === '}') { depth--; cur += ch; continue; }
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

// ── H5：淘汰台账诚实度与棘轮基线守卫 ──
function cahH5ReadDiskRatchetBounds(root) {
  const obsScriptPath = join(root, 'skill', 'check-brick-observations.mjs');
  if (!existsSync(obsScriptPath)) return { hasObsScript: false, diskSurvived: 0, diskBiome: 0 };
  const obsTxt = readFileSync(obsScriptPath, 'utf8');
  const sm = obsTxt.match(/SURVIVED_MAX\s*=\s*(-?\d+)/);
  const bm = obsTxt.match(/BIOME_ERRORS_MAX\s*=\s*(-?\d+)/);
  return {
    hasObsScript: true,
    diskSurvived: sm ? Number(sm[1]) : 999,
    diskBiome: bm ? Number(bm[1]) : 999
  };
}

function cahH5AuditBrickEntry(root, b, advisoryIds, hasObsScript, fails) {
  const regId = b.registryId || `${b.brick}@stage4`;
  if (advisoryIds.has(regId) && Number(b.actionsChanged) > 0) {
    fails.push(`H5 淘汰台账虚报：${b.brick}（${regId}）在 wiring-baseline 中处于未接线 advisory，不许填 actionsChanged=${b.actionsChanged} 架空三批淘汰制`);
  }
  if (!hasObsScript || Number(b.actionsChanged) <= 0) return;
  const ref = typeof b.evidenceRef === 'string' ? b.evidenceRef.trim() : '';
  if (!ref) {
    fails.push(`H5 淘汰台账无凭据：${b.brick} 声称 actionsChanged=${b.actionsChanged} 但未提供 evidenceRef 文件锚点`);
    return;
  }
  const refFile = ref.split('#')[0];
  if (!existsSync(resolve(root, refFile))) {
    fails.push(`H5 淘汰台账凭据悬空：${b.brick} 的 evidenceRef="${ref}" 目标文件不存在`);
  }
}

export function auditH5LedgerHonesty(root, overrides = {}) {
  const fails = [];
  const { hasObsScript, diskSurvived, diskBiome } = cahH5ReadDiskRatchetBounds(root);
  const ledgerRes = readJsonStrict(join(root, 'ledger.json'));
  const baseRes = readJsonStrict(join(root, 'skill', 'wiring-baseline.json'));
  if (!ledgerRes.ok || !Array.isArray(ledgerRes.value?.bricks)) {
    return { fails: ['H5 ledger.json 缺失或结构损坏'] };
  }
  const advisoryIds = new Set(
    baseRes.ok && Array.isArray(baseRes.value?.advisory)
      ? baseRes.value.advisory.map((a) => a && a.id).filter(Boolean)
      : []
  );

  for (const b of ledgerRes.value.bricks) cahH5AuditBrickEntry(root, b, advisoryIds, hasObsScript, fails);

  const survivedMax = overrides.survivedMax ?? diskSurvived;
  const biomeMax = overrides.biomeMax ?? diskBiome;
  if (!Number.isInteger(survivedMax) || survivedMax !== 0) {
    fails.push(`H5 Stryker 棘轮上限被调松：SURVIVED_MAX=${survivedMax}（已清零锁死为 0，严禁回调大于 0）`);
  }
  if (biomeMax !== 0) {
    fails.push(`H5 Biome error 棘轮退化：BIOME_ERRORS_MAX=${biomeMax}（已清零，严禁回调大于 0）`);
  }
  return { fails };
}

// ── H6：旧路径残留与技能入口防人格分裂 ──
export function auditH6LegacyPathAndSplit(root) {
  const fails = [];
  const legacyToken = ['.node-contract', 'adapters'].join('/');

  for (const skRel of ['donegate/SKILL.md', 'donegate-judge/SKILL.md']) {
    const p = join(root, skRel);
    if (!existsSync(p)) continue;
    const t = readFileSync(p, 'utf8');
    if (/^#\s*节点契约/m.test(t)) fails.push(`H6 ${skRel} 仍残留旧标题「# 节点契约」`);
    if (/没有替你采集证据的运行器|状态全靠你记录/.test(t)) {
      fails.push(`H6 ${skRel} 出现人格分裂表述（「没有运行器/状态全靠你记录」与 runner/donegate.mjs 冲突）`);
    }
  }

  const scanDirs = ['donegate', 'donegate-judge', 'donegate-forge', 'runner', 'skill', 'docs'];
  const walk = (d) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      const rel = relative(root, p).split(sep).join('/');
      if (rel === 'skill/check-ai-habits.mjs' || rel === 'docs/变更登记-接手后.md' || rel.startsWith('skill/pilot-')) continue;
      if (e.isDirectory()) walk(p);
      else if (/\.(md|mjs|cjs|js)$/.test(e.name)) {
        const txt = readFileSync(p, 'utf8');
        if (txt.includes(legacyToken)) {
          fails.push(`H6 ${rel} 含已废弃旧路径 ${legacyToken}（应统一为 .donegate/adapters）`);
        }
      }
    }
  };
  for (const sd of scanDirs) walk(join(root, sd));
  return { fails };
}

export function runAllAudits(root) {
  const r1 = auditH1HandoffCleanClone(root);
  const r2 = auditH2LifecycleAndSelfHost(root);
  const r3 = auditH3CrossDocCounts(root);
  const r4 = auditH4NegativeFixtureAssertions(root);
  const r5 = auditH5LedgerHonesty(root);
  const r6 = auditH6LegacyPathAndSplit(root);
  return {
    rows: [
      ['H1 交接单净仓实测对齐', r1],
      ['H2 无跳门全链路与防伪/契约预检', r2],
      ['H3 跨文档计数与必红断言对齐', r3],
      ['H4 负样本退出码+原因双重断言', r4],
      ['H5 淘汰台账诚实度与棘轮守卫', r5],
      ['H6 旧路径与技能入口防分裂', r6]
    ],
    fails: [...r1.fails, ...r2.fails, ...r3.fails, ...r4.fails, ...r5.fails, ...r6.fails]
  };
}

function runRedSelfTest(root) {
  let bad = 0;
  const check = (label, ok, detail = '') => {
    console.log('  ' + (ok ? '✓' : '✗') + ' ' + label + (!ok && detail ? ' → ' + detail : ''));
    if (!ok) bad++;
  };

  // 先确认真实仓库正样本全绿
  const live = runAllAudits(root);
  check('真实仓库正样本：H1–H6 六项全绿', live.fails.length === 0, live.fails.join('；'));

  const tmp = mkdtempSync(join(tmpdir(), 'dg-habits-red-'));
  try {
    // 红样本 1 (H1)：HANDOFF 谎报净仓「通过 17、未验证 0」
    const d1 = join(tmp, 'h1');
    mkdirSync(join(d1, 'contracts/c1'), { recursive: true });
    writeFileSync(join(d1, 'INTENT.md'), '# 意图\n## 为什么做\na\n## 服务谁\nb\n## 什么算成功\n- s\n## 明确不做什么\n- n\n冒烟命令：node -e "process.exit(0)"\n');
    writeFileSync(join(d1, 'CONSTRAINTS.md'), '# 约束\n必须 直读退出码\n');
    writeFileSync(join(d1, 'contracts/c1/contract.json'), JSON.stringify({
      id: 'c1', title: 't', why: 'w', scope: [], owner: '业主', provisional: true,
      obligations: [{ id: 'o1', kind: 'command', command: 'node -e ""', expect: { exitCode: 0 }, required: true, claim: 'c', observable: 'o', scope: 's', inputClasses: ['正常'], servesSuccessCriterion: 's' }]
    }));
    writeFileSync(join(d1, 'HANDOFF.md'), 'node runner/donegate.mjs status # 期望「本轮 1 项：通过 1、未通过 0、未验证 0」\nnode runner/donegate.mjs gaps # 期望 1 条\n');
    const rRed1 = auditH1HandoffCleanClone(d1);
    check('必红样本 1 (H1)：净仓无证据却在 HANDOFF 写「通过 1」→ 必红', rRed1.fails.some((f) => f.includes('失真')));

    // 红样本 2 (H2)：契约缺「异常」输入类别或 breakPatch 失效 → 必红
    const d2 = join(tmp, 'h2');
    cpSync(d1, d2, { recursive: true });
    const rRed2 = auditH2LifecycleAndSelfHost(d2);
    check('必红样本 2 (H2)：自举契约缺「边界/异常」类别与 breakPatch → 必红', rRed2.fails.some((f) => f.includes('缺少「异常」')) && rRed2.fails.some((f) => f.includes('breakPatch')));

    // 红样本 3 (H3)：functions/README 孤儿契约数少写 + 决策记录必红样本数虚报 → 必红
    const d3 = join(tmp, 'h3');
    cpSync(d1, d3, { recursive: true });
    mkdirSync(join(d3, 'functions'), { recursive: true });
    writeFileSync(join(d3, 'functions/README.md'), '孤儿契约 4 条\n');
    mkdirSync(join(d3, 'decisions'), { recursive: true });
    mkdirSync(join(d3, 'skill'), { recursive: true });
    writeFileSync(join(d3, 'skill/check-demo.mjs'), "t('必红样本 1', true);\n");
    writeFileSync(join(d3, 'decisions/2026-11-21-demo.md'), '**取代关系**：不取代。\n门禁 `check-demo.mjs`（自带七个必红样本）。\n');
    const rRed3 = auditH3CrossDocCounts(d3);
    check('必红样本 3 (H3)：functions 孤儿计数漂移 + 决策必红样本虚报 → 必红',
      rRed3.fails.some((f) => f.includes('孤儿契约数漂移')) && rRed3.fails.some((f) => f.includes('声称 check-demo.mjs')));

    // 红样本 4 (H4)：适配器夹具只查 rTrunc.status === 3 不查 stderr → 必红
    const d4 = join(tmp, 'h4');
    mkdirSync(join(d4, 'tests/adapters/fake'), { recursive: true });
    writeFileSync(join(d4, 'tests/adapters/fake/verify.mjs'), "c.check('truncated-json 退 3', rTrunc.status === 3);\n");
    const rRed4 = auditH4NegativeFixtureAssertions(d4);
    check('必红样本 4 (H4)：负样本只测 status === 3 不测 stderr 原因 → 必红', rRed4.fails.some((f) => f.includes('未同时断言 stderr')));

    // 红样本 5 (H5)：未接线 advisory 砖虚报 actionsChanged=1 或调松 SURVIVED_MAX → 必红
    const d5 = join(tmp, 'h5');
    mkdirSync(join(d5, 'skill'), { recursive: true });
    writeFileSync(join(d5, 'skill/wiring-baseline.json'), JSON.stringify({ pending: [], advisory: [{ id: 'beads@stage4', reason: '不作判据' }] }));
    writeFileSync(join(d5, 'ledger.json'), JSON.stringify({ bricks: [{ brick: 'beads', registryId: 'beads@stage4', wiredAtBatch: 1, actionsChanged: 1 }] }));
    const rRed5 = auditH5LedgerHonesty(d5, { survivedMax: 1 });
    check('必红样本 5 (H5)：advisory 砖虚报 actionsChanged=1 且调高 SURVIVED_MAX → 必红',
      rRed5.fails.some((f) => f.includes('虚报')) && rRed5.fails.some((f) => f.includes('棘轮上限')));

    // 红样本 6 (H6)：SKILL.md 出现「没有运行器」或残留 .node-contract/adapters → 必红
    const d6 = join(tmp, 'h6');
    mkdirSync(join(d6, 'donegate'), { recursive: true });
    mkdirSync(join(d6, 'docs'), { recursive: true });
    writeFileSync(join(d6, 'donegate/SKILL.md'), '# 节点契约 · 写方\n它没有替你采集证据的运行器。\n');
    writeFileSync(join(d6, 'docs/x.md'), '输出在 ' + ['.node-contract', 'adapters'].join('/') + '/stryker\n');
    const rRed6 = auditH6LegacyPathAndSplit(d6);
    check('必红样本 6 (H6)：旧路径残留与 SKILL.md 无运行器分裂表述 → 必红',
      rRed6.fails.some((f) => f.includes('人格分裂')) && rRed6.fails.some((f) => f.includes('已废弃旧路径')));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  console.log(bad === 0 ? '\nRESULT: PASS 防 AI 惯犯六项门禁与必红自检全过' : `\nRESULT: FAIL ${bad} 项未过`);
  return bad === 0 ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const rIdx = argv.indexOf('--root');
  const root = resolve(rIdx >= 0 && argv[rIdx + 1] ? argv[rIdx + 1] : REPO);
  if (!existsSync(root)) { console.error('根目录不存在：' + root); process.exit(3); }
  if (argv.includes('--red-self-test')) process.exit(runRedSelfTest(root));

  const res = runAllAudits(root);
  console.log(`=== 防 AI 惯犯六项门禁核查（${root}） ===`);
  for (const [name, r] of res.rows) {
    if (r.skip) console.log(`  - ${name}：SKIP（非自举包布局）`);
    else if (r.fails.length === 0) console.log(`  ✓ ${name} → PASS`);
    else {
      console.log(`  ✗ ${name} → ${r.fails.length} 处违例`);
      for (const f of r.fails) console.log('    · ' + f);
    }
  }
  if (res.fails.length > 0) {
    console.log(`RESULT: FAIL 检出 ${res.fails.length} 处惯犯类问题`);
    process.exit(1);
  }
  console.log('RESULT: PASS 防 AI 惯犯六项门禁全绿');
  process.exit(0);
}
