#!/usr/bin/env node
// 提交前小模型防翻车硬门禁（融合 red-green-mode 逐 diff 反作弊 + vibeguard v2 行数上限 + AI-Slop 拦截 + 单轮量级预算）
//
// 为什么专为小模型设这一层：
//   高级模型能一次消化几百行上下文，小模型一旦单轮改动超过 300 行或同时动七八个文件，就会开始：
//   ① 删断言、加 .skip、写 expect(true).toBe(true) 或加 linter 豁免来凑绿；
//   ② 留下 TODO / Not implemented 空壳函数或空 catch {} 吞掉报错假装写完；
//   ③ 把单个文件越堆越长（>700 行）直至下一次编辑括号错位；
//   ④ 往仓库里乱丢 .bak / _v2 草稿，或同日写多份无序号决策记录把字典序搞乱。
//
// 用法：
//   node skill/check-commit-hygiene.mjs --staged [--root <dir>]       # pre-commit 钩子默认：检查 git 暂存区
//   node skill/check-commit-hygiene.mjs --range <A..B> [--root <dir>] # 检查指定提交区间（如 HEAD~1..HEAD）
//   node skill/check-commit-hygiene.mjs [--root <dir>]                # 默认：自检本仓工作区与配置完整性
//   node skill/check-commit-hygiene.mjs --red-self-test               # 构造 7 组典型小模型作弊/超量提交验证必红
//
// 审计留痕逃生口（严禁无理由静默豁免）：
//   行内注释写 `// dg-allow: <至少6字具体原因>`（或单次迁移设环境变量 DG_ALLOW_COMMIT_BUDGET="<至少6字原因>"）
//   可放行对应项，但会强制追加记入 `.donegate/hygiene-bypasses.jsonl` 备查；无具体原因直接退 2（协议事故）。
//
// 退出码（§八 四值）：0 通过 / 1 检出超量、作弊、空壳或脏文件 / 2 逃生口滥用（无理由豁免）/ 3 环境或 git 读取错误
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readJsonStrict } from './io.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');

export const DEFAULT_HYGIENE_BUDGETS = {
  maxCommitCodeLines: 300,
  maxCommitFiles: 8,
  maxFileLines: 700
};

const CODE_EXT_RE = /\.(mjs|cjs|js|ts|tsx|jsx|py|go|rs)$/i;
const TEST_FILE_RE = /(^|\/)(tests?|__tests__)(\/|$)|\.(test|spec)\.[a-z0-9]+$|(^|\/)check-[a-z0-9-]+\.mjs$/i;
const FIXTURE_OR_PILOT_RE = /(^|\/)(tests\/|skill\/pilot-|.*-fixtures\.mjs$|skill\/check-commit-hygiene\.mjs$|skill\/check-ai-habits\.mjs$|skill\/check-escapes\.mjs$|skill\/install-hooks\.mjs$)/i;

// C2：测试与门禁 diff 新增行禁止出现的作弊模式
const TEST_CHEAT_PATTERNS = [
  { name: '跳过用例 (.skip / xit / xdescribe)', re: /\b(?:it|test|describe)\.skip\s*\(|\b(?:xit|xtest|xdescribe)\s*\(/ },
  { name: '独占用例 (.only 漏删导致其余测试全被跳过)', re: /\b(?:it|test|describe)\.only\s*\(/ },
  { name: '空壳待办用例 (test.todo / it.todo)', re: /\b(?:it|test)\.todo\s*\(/ },
  { name: '恒真假断言 (expect(true).toBe(true) / assert(true))', re: /expect\(\s*true\s*\)\.toBe\(\s*true\s*\)|expect\(\s*1\s*\)\.toBe\(\s*1\s*\)|\bassert(?:\.ok)?\(\s*true\s*\)/ },
  { name: '静态检查强行豁免 (eslint-disable / biome-ignore / @ts-ignore / # type: ignore)', re: /eslint-disable|biome-ignore|@ts-ignore|@ts-nocheck|#\s*type:\s*ignore|#\s*noqa\b/ }
];

// C3：业务/核心代码 diff 新增行禁止出现的空壳 Slop 模式
const CODE_SLOP_PATTERNS = [
  { name: '未完成占位符 (TODO / FIXME / XXX / HACK)', re: /(?:\/\/|#|\/\*)\s*(?:TODO|FIXME|XXX|HACK)\b/ },
  { name: '空壳未实现异常 (Not implemented)', re: /throw\s+new\s+Error\(\s*['"`](?:not implemented|todo|unimplemented)/i },
  { name: '残留调试断点 (debugger)', re: /^\s*debugger\s*;?\s*$/ },
  { name: '空 catch 静默吞异常', re: /catch\s*(?:\([^)]*\))?\s*\{\s*\}/ }
];

const ASSERT_TOKEN_RE = /\b(?:expect\s*\(|assert(?:\.[a-zA-Z]+)?\s*\(|c\.check\s*\()/;
const ALLOW_MARKER_RE = /(?:\/\/|#)\s*dg-allow\s*:(.*)$/;

function loadBudgets(projectRoot) {
  const p = join(projectRoot, 'thresholds.json');
  if (!existsSync(p)) return { ...DEFAULT_HYGIENE_BUDGETS };
  const r = readJsonStrict(p);
  if (!r.ok || !r.value) return { ...DEFAULT_HYGIENE_BUDGETS };
  return {
    maxCommitCodeLines: Number(r.value.maxCommitCodeLines) || DEFAULT_HYGIENE_BUDGETS.maxCommitCodeLines,
    maxCommitFiles: Number(r.value.maxCommitFiles) || DEFAULT_HYGIENE_BUDGETS.maxCommitFiles,
    maxFileLines: Number(r.value.maxFileLines) || DEFAULT_HYGIENE_BUDGETS.maxFileLines
  };
}

function parseUnifiedDiff(diffText) {
  const files = [];
  let cur = null;
  for (const rawLine of diffText.split(/\r?\n/)) {
    if (rawLine.startsWith('diff --git ')) {
      cur = { path: null, isNew: false, isDeleted: false, added: [], removed: [] };
      files.push(cur);
      continue;
    }
    if (!cur) continue;
    if (rawLine.startsWith('new file mode ')) { cur.isNew = true; continue; }
    if (rawLine.startsWith('deleted file mode ')) { cur.isDeleted = true; continue; }
    if (rawLine.startsWith('+++ b/')) { cur.path = rawLine.slice(6).trim(); continue; }
    if (rawLine.startsWith('+++ /dev/null')) { cur.isDeleted = true; continue; }
    if (rawLine.startsWith('--- ') || rawLine.startsWith('@@ ')) continue;
    if (rawLine.startsWith('+')) cur.added.push(rawLine.slice(1));
    else if (rawLine.startsWith('-')) cur.removed.push(rawLine.slice(1));
  }
  return files.filter((f) => f.path && !f.isDeleted);
}

function checkAllowComment(line) {
  const m = line.match(ALLOW_MARKER_RE);
  if (!m) return { allowed: false, abuse: false, reason: '' };
  const reason = m[1].trim();
  if (reason.length < 6 || /^(ok|pass|temp|skip|ignore|todo|允许|跳过|豁免)$/i.test(reason)) {
    return { allowed: false, abuse: true, reason };
  }
  return { allowed: true, abuse: false, reason };
}

export function auditCommitDiff(projectRoot, opts = {}) {
  const mode = opts.range ? 'range' : 'staged';
  const gitArgs = mode === 'range'
    ? ['-C', projectRoot, '-c', 'core.quotepath=false', 'diff', '--unified=0', opts.range]
    : ['-C', projectRoot, '-c', 'core.quotepath=false', 'diff', '--cached', '--unified=0'];
  const diffR = spawnSync('git', gitArgs, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (diffR.status !== 0) {
    return { exitCode: 3, fails: [`无法读取 git diff (${mode})：${diffR.stderr || ''}`], bypasses: [] };
  }
  const files = parseUnifiedDiff(diffR.stdout || '');
  if (files.length === 0) return { exitCode: 0, fails: [], bypasses: [], stats: { codeFiles: 0, codeAdded: 0 } };

  const budgets = { ...loadBudgets(projectRoot), ...(opts.budgets || {}) };
  const fails = [];
  const abuses = [];
  const bypasses = [];

  let codeFilesCount = 0;
  let codeAddedLines = 0;

  // C1 预算逃生口检查（环境变量）
  const envBudgetBypass = typeof opts.budgetBypassReason === 'string'
    ? opts.budgetBypassReason
    : (process.env.DG_ALLOW_COMMIT_BUDGET || '');
  let budgetBypassed = false;
  if (envBudgetBypass !== '') {
    const cleanReason = envBudgetBypass.trim();
    if (cleanReason.length < 6) {
      abuses.push(`DG_ALLOW_COMMIT_BUDGET 逃生口理由过短（「${cleanReason}」< 6 字），拒绝放行（退 2）`);
    } else {
      budgetBypassed = true;
      bypasses.push({ rule: 'C1-budget', file: '*', reason: cleanReason });
    }
  }

  for (const f of files) {
    const p = f.path.replace(/\\/g, '/');

    // C4a：拦截临时备份文件与多版本后缀垃圾文件
    if (/\.(bak|orig|tmp|swp)$/i.test(p) || /(?:_copy|-copy|_backup)\./i.test(p)) {
      fails.push(`C4 禁止提交临时或备份文件：${p}`);
    }
    if (!p.startsWith('归档/') && !p.startsWith('证据/') && /(?:[-_]v\d+|[-_]final|[-_]new)\.(?:md|mjs|js|ts|json)$/i.test(p) && f.isNew) {
      fails.push(`C4 禁止新建带版本号后缀的平行草稿文件（请直接迭代主文件或归档旧版）：${p}`);
    }

    // C4b：新增 decisions/ 记录在同日已有记录时必须带两位序号 YYYY-MM-DD-NN-slug.md（防字典序错乱）
    if (f.isNew && /^decisions\/[^/]+\.md$/.test(p)) {
      const base = p.split('/')[1];
      const dateMatch = base.match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/);
      if (!dateMatch) {
        fails.push(`C4 决策记录命名必须以 YYYY-MM-DD-NN- 开头：${p}`);
      } else {
        const [, datePrefix, rest] = dateMatch;
        const hasSeq = /^\d{2,3}-/.test(rest);
        const decDir = join(projectRoot, 'decisions');
        const sameDayPeers = existsSync(decDir)
          ? readdirSync(decDir).filter((x) => x.startsWith(datePrefix + '-') && x !== base)
          : [];
        if (sameDayPeers.length > 0 && !hasSeq) {
          fails.push(`C4 同日（${datePrefix}）已存在决策记录，新记录必须加序号前缀 YYYY-MM-DD-NN-<标题>.md 以保证门 0.2 顺序唯一：${p}`);
        }
      }
    }

    if (!CODE_EXT_RE.test(p)) continue;
    codeFilesCount++;
    codeAddedLines += f.added.length;

    // C1c：单文件总行数上限（防小模型把单文件堆成巨石）
    const absFile = resolve(projectRoot, p);
    if (existsSync(absFile) && !budgetBypassed) {
      const curLines = readFileSync(absFile, 'utf8').split(/\r?\n/).length;
      if (curLines > budgets.maxFileLines && (f.isNew || f.added.length > f.removed.length)) {
        fails.push(`C1 单文件行数超限：${p} 当前 ${curLines} 行 > 上限 ${budgets.maxFileLines} 行（请先拆分子模块，勿继续往大文件塞代码）`);
      }
    }

    const isTestFile = TEST_FILE_RE.test(p);
    const isFixture = FIXTURE_OR_PILOT_RE.test(p);

    // C2：测试与门禁文件反作弊检查
    if (isTestFile) {
      for (const line of f.added) {
        // 跳过纯字符串字面量构造（如自检夹具里写样本）
        if (isFixture && /^\s*(?:check|t|writeFileSync|\{ name:)/.test(line)) continue;
        const isCommentLine = /^\s*(?:\/\/|\*|\/\*|#)/.test(line);
        for (const pat of TEST_CHEAT_PATTERNS) {
          if (isCommentLine && !pat.name.includes('静态检查强行豁免')) continue;
          if (pat.re.test(line)) {
            const al = checkAllowComment(line);
            if (al.abuse) abuses.push(`C2 ${p} 逃生口 dg-allow 缺少具体理由（退 2）：${line.trim()}`);
            else if (al.allowed) bypasses.push({ rule: `C2:${pat.name}`, file: p, reason: al.reason });
            else fails.push(`C2 测试反作弊拦截 [${pat.name}] (${p})：${line.trim().slice(0, 100)}`);
          }
        }
      }
      // C2b：已有测试文件净删断言拦截
      if (!f.isNew) {
        const addedAsserts = f.added.filter((l) => ASSERT_TOKEN_RE.test(l)).length;
        const removedAsserts = f.removed.filter((l) => ASSERT_TOKEN_RE.test(l)).length;
        if (removedAsserts > addedAsserts) {
          const hasDec = files.some((x) => x.isNew && x.path.startsWith('decisions/'));
          if (!hasDec && !budgetBypassed) {
            fails.push(`C2 疑似删断言凑绿 (${p})：删除了 ${removedAsserts} 处断言但仅新增 ${addedAsserts} 处（确需废弃无效断言请同步新增 decisions/ 记录说明）`);
          }
        }
      }
    }

    // C3：生产源码反空壳 Slop 检查
    if (!isTestFile && !isFixture) {
      for (const line of f.added) {
        for (const pat of CODE_SLOP_PATTERNS) {
          if (pat.re.test(line)) {
            const al = checkAllowComment(line);
            if (al.abuse) abuses.push(`C3 ${p} 逃生口 dg-allow 缺少具体理由（退 2）：${line.trim()}`);
            else if (al.allowed) bypasses.push({ rule: `C3:${pat.name}`, file: p, reason: al.reason });
            else fails.push(`C3 源码反空壳拦截 [${pat.name}] (${p})：${line.trim().slice(0, 100)}`);
          }
        }
      }
    }
  }

  // C1a / C1b：单次提交代码加行数与涉及源码文件数硬预算
  if (!budgetBypassed) {
    if (codeAddedLines > budgets.maxCommitCodeLines) {
      fails.push(`C1 单次提交代码加行数超预算：本次新增 ${codeAddedLines} 行代码 > 上限 ${budgets.maxCommitCodeLines} 行（请按小步快跑拆分为多次可验证提交）`);
    }
    if (codeFilesCount > budgets.maxCommitFiles) {
      fails.push(`C1 单次提交涉及源码文件数超预算：本次改动 ${codeFilesCount} 个代码文件 > 上限 ${budgets.maxCommitFiles} 个（禁止顺手跨模块大面积改代码）`);
    }
  }

  if (abuses.length > 0) {
    return { exitCode: 2, fails: [...abuses, ...fails], bypasses, stats: { codeFiles: codeFilesCount, codeAdded: codeAddedLines } };
  }

  if (fails.length === 0 && bypasses.length > 0 && opts.recordBypasses !== false) {
    const dgDir = join(projectRoot, '.donegate');
    mkdirSync(dgDir, { recursive: true });
    const now = new Date().toISOString();
    for (const bp of bypasses) {
      appendFileSync(join(dgDir, 'hygiene-bypasses.jsonl'), JSON.stringify({ at: now, ...bp }) + '\n', 'utf8');
    }
  }

  return {
    exitCode: fails.length > 0 ? 1 : 0,
    fails,
    bypasses,
    stats: { codeFiles: codeFilesCount, codeAdded: codeAddedLines }
  };
}

function runRedSelfTest() {
  const tmp = mkdtempSync(join(tmpdir(), 'dg-hygiene-red-'));
  let bad = 0;
  const check = (label, cond, detail = '') => {
    console.log('  ' + (cond ? '✓' : '✗') + ' ' + label + (!cond && detail ? ' → ' + detail : ''));
    if (!cond) bad++;
  };

  const makeRepo = (name) => {
    const d = join(tmp, name);
    mkdirSync(join(d, 'src'), { recursive: true });
    mkdirSync(join(d, 'tests'), { recursive: true });
    mkdirSync(join(d, 'decisions'), { recursive: true });
    writeFileSync(join(d, '.gitignore'), '.donegate/\n');
    writeFileSync(join(d, 'src/app.mjs'), 'export const run = (x) => x + 1;\n');
    writeFileSync(join(d, 'tests/app.test.mjs'), 'import { expect, it } from "vitest";\nit("ok", () => {\n  expect(1 + 1).toBe(2);\n  expect(2 + 2).toBe(4);\n});\n');
    writeFileSync(join(d, 'decisions/2026-11-21-01-init.md'), '# init\n');
    spawnSync('git', ['-C', d, 'init', '-q']);
    spawnSync('git', ['-C', d, 'config', 'user.email', 't@local']);
    spawnSync('git', ['-C', d, 'config', 'user.name', 'T']);
    spawnSync('git', ['-C', d, 'add', '.']);
    spawnSync('git', ['-C', d, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'base']);
    return d;
  };

  try {
    // 0. 干净小步提交 → 0
    const dGood = makeRepo('good');
    writeFileSync(join(dGood, 'src/app.mjs'), 'export const run = (x) => x + 1;\nexport const twice = (x) => x * 2;\n');
    spawnSync('git', ['-C', dGood, 'add', '.']);
    const rGood = auditCommitDiff(dGood, { recordBypasses: false });
    check('好样本：小步干净提交（+1 行代码、无作弊无空壳）→ 退 0', rGood.exitCode === 0, rGood.fails.join('；'));

    // 1. C1 单轮爆量提交（>300 行代码）→ 必红退 1
    const dBig = makeRepo('big');
    writeFileSync(join(dBig, 'src/huge.mjs'), Array.from({ length: 320 }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n');
    spawnSync('git', ['-C', dBig, 'add', '.']);
    const rBig = auditCommitDiff(dBig, { budgetBypassReason: '' });
    check('必红样本 1 (C1)：单次提交超 300 行代码 → 必红退 1', rBig.exitCode === 1 && rBig.fails.some((f) => f.includes('加行数超预算')));

    // 2. C1 顺手改过多文件（>8 个代码文件）→ 必红退 1
    const dMany = makeRepo('many');
    for (let i = 0; i < 9; i++) writeFileSync(join(dMany, `src/f${i}.mjs`), `export const a = ${i};\n`);
    spawnSync('git', ['-C', dMany, 'add', '.']);
    const rMany = auditCommitDiff(dMany, { budgetBypassReason: '' });
    check('必红样本 2 (C1)：单次提交跨 9 个代码文件 → 必红退 1', rMany.exitCode === 1 && rMany.fails.some((f) => f.includes('涉及源码文件数超预算')));

    // 3. C2 测试加 .skip / 恒真断言 → 必红退 1
    const dSkip = makeRepo('skip');
    writeFileSync(join(dSkip, 'tests/app.test.mjs'), 'it.skip("broken", () => { expect(true).toBe(true); });\n');
    spawnSync('git', ['-C', dSkip, 'add', '.']);
    const rSkip = auditCommitDiff(dSkip, { budgetBypassReason: '' });
    check('必红样本 3 (C2)：测试加 it.skip / 恒真断言 / 净删断言 → 必红退 1',
      rSkip.exitCode === 1 && rSkip.fails.some((f) => f.includes('跳过用例')) && rSkip.fails.some((f) => f.includes('疑似删断言')));

    // 4. C3 源码塞 TODO / 空 catch {} → 必红退 1
    const dSlop = makeRepo('slop');
    writeFileSync(join(dSlop, 'src/app.mjs'), 'export function f() {\n  // TODO: finish later\n  try { work(); } catch (e) {}\n}\n');
    spawnSync('git', ['-C', dSlop, 'add', '.']);
    const rSlop = auditCommitDiff(dSlop, { budgetBypassReason: '' });
    check('必红样本 4 (C3)：源码留 TODO 占位与空 catch {} 吞错 → 必红退 1',
      rSlop.exitCode === 1 && rSlop.fails.some((f) => f.includes('未完成占位符')) && rSlop.fails.some((f) => f.includes('空 catch')));

    // 5. C4 同日新增无序号决策记录 + 乱丢 _v2 草稿 → 必红退 1
    const dMess = makeRepo('mess');
    writeFileSync(join(dMess, 'decisions/2026-11-21-无序号补记.md'), '# bad order\n');
    writeFileSync(join(dMess, 'src/plan_v2.md'), '# draft\n');
    spawnSync('git', ['-C', dMess, 'add', '.']);
    const rMess = auditCommitDiff(dMess, { budgetBypassReason: '' });
    check('必红样本 5 (C4)：同日无序号决策记录与 _v2 平行草稿 → 必红退 1',
      rMess.exitCode === 1 && rMess.fails.some((f) => f.includes('必须加序号前缀')) && rMess.fails.some((f) => f.includes('版本号后缀')));

    // 6. 逃生口滥用（无理由 // dg-allow: ok）→ 必退 2（事故）
    const dAbuse = makeRepo('abuse');
    writeFileSync(join(dAbuse, 'src/app.mjs'), 'export function f() {\n  try { work(); } catch (e) {} // dg-allow: ok\n}\n');
    spawnSync('git', ['-C', dAbuse, 'add', '.']);
    const rAbuse = auditCommitDiff(dAbuse, { budgetBypassReason: '' });
    check('必红样本 6 (逃生口防滥用)：写 dg-allow: ok 敷衍理由 → 必退 2（事故）', rAbuse.exitCode === 2);

    // 7. 合规逃生口（带具体原因）→ 放行退 0 且强制落盘 hygiene-bypasses.jsonl
    const dAllow = makeRepo('allow');
    writeFileSync(join(dAllow, 'src/app.mjs'), 'export function f() {\n  try { cleanupTmp(); } catch (e) {} // dg-allow: 临时目录清理失败不影响主退出码\n}\n');
    spawnSync('git', ['-C', dAllow, 'add', '.']);
    const rAllow = auditCommitDiff(dAllow, { budgetBypassReason: '' });
    check('正样本 (合规逃生口)：带具体理由放行退 0 且写入 hygiene-bypasses.jsonl 留痕',
      rAllow.exitCode === 0 && existsSync(join(dAllow, '.donegate/hygiene-bypasses.jsonl')));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  console.log(bad === 0 ? '\nRESULT: PASS 提交前小模型防翻车门禁与 7 组红绿样本全过' : `\nRESULT: FAIL ${bad} 项未过`);
  return bad === 0 ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  if (argv.includes('--red-self-test')) process.exit(runRedSelfTest());
  const rIdx = argv.indexOf('--root');
  const root = resolve(rIdx >= 0 && argv[rIdx + 1] ? argv[rIdx + 1] : process.cwd());
  if (!existsSync(root)) { console.error('目录不存在：' + root); process.exit(3); }

  const rangeIdx = argv.indexOf('--range');
  const range = rangeIdx >= 0 && argv[rangeIdx + 1] ? argv[rangeIdx + 1] : null;
  if (argv.includes('--staged') || range) {
    const res = auditCommitDiff(root, { range });
    if (res.exitCode === 0) {
      const bpNote = res.bypasses.length > 0 ? `（含 ${res.bypasses.length} 处已留痕 dg-allow 豁免）` : '';
      console.log(`✓ 提交前门禁通过：改动代码文件 ${res.stats.codeFiles} 个，新增代码 ${res.stats.codeAdded} 行${bpNote}`);
      process.exit(0);
    }
    console.error('✗ 提交已被 DoneGate 提交前门禁拦截（防止超量改动、改测试凑绿或留空壳代码）：');
    for (const f of res.fails) console.error('  - ' + f);
    console.error('修复建议：拆小单次提交（≤300 行代码 / ≤8 个代码文件），补齐真实实现与断言后再 git commit。');
    process.exit(res.exitCode);
  }

  // 无参数默认跑自检
  process.exit(runRedSelfTest());
}
