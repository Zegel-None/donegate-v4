// 砂浆适配器 · Biome 静态检查观测（Mortar Protocol v1.1 · role=soft，零状态/禁词键）
//
// 为什么这块砖值得接：它给出「JS/TS 语法与可疑写法」的机器读数，且只读它自己的 JSON 产物。
// 它的退出码语义是**有诊断退 1、干净退 0**——与「跑不起来」同形，所以归一化必须在这里做：
//   可变声明时 → 0；上游跑不起来/JSON 读不出 → 3；协议违规 → 2。
//
// 诚实边界：Biome 是静态检查，**不判断业务正确性**，也不替代测试；它的 error 数只说明「有可疑写法」，
// 不说明「这次改动做坏了什么」。要判业务，请用判据与变异实验，不要用本适配器的计数直接下结论。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const shaBytes = (buf) => createHash('sha256').update(buf).digest('hex');
const fail = (code, msg) => { console.error(msg); process.exit(code); };
const argv = process.argv.slice(2);
if (argv.includes('--stage') || argv.includes('--checked-by')) fail(2, '协议违规：禁止传入 --stage 或 --checked-by');
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const dryRun = argv.includes('--dry-run');
const rootDir = resolve(arg('--root', process.cwd()));
const registryId = arg('--registry-id', 'biome@stage4');

const regPath = existsSync(join(rootDir, 'adapters.registry.json')) ? join(rootDir, 'adapters.registry.json') : join(REPO, 'adapters.registry.json');
let reg;
try { reg = JSON.parse(readFileSync(regPath, 'utf8')); } catch (e) { fail(2, 'registry 不可读：' + e.message); }
const entry = Array.isArray(reg.adapters) ? reg.adapters.find((a) => a.id === registryId && a.tool === 'biome') : null;
if (!entry) fail(2, '未登记的 --registry-id：' + registryId);

const binSpec = arg('--bin', 'biome');
const runCmd = (args) => process.platform === 'win32' && !/[\\/]/.test(binSpec)
  ? spawnSync('cmd.exe', ['/d', '/c', binSpec, ...args], { cwd: rootDir, encoding: 'utf8', timeout: 120000 })
  : spawnSync(binSpec, args, { cwd: rootDir, encoding: 'utf8', timeout: 120000 });

// 版本实时读（`biome --version` 输出形如 "Version: 2.6.8"），源码内不许出现版本常量
const verR = runCmd(['--version']);
if (verR.error || verR.status !== 0) fail(3, 'biome 不可用：' + binSpec);
const verMatch = ((verR.stdout || '') + (verR.stderr || '')).match(/(\d+\.\d+\.\d+)/);
if (!verMatch) fail(3, '无法解析 biome 版本');
const toolVer = verMatch[1];

const git = (a) => spawnSync('git', ['-C', rootDir, ...a], { encoding: 'utf8' });
let anchor = { head: null, worktreeHash: null, isDirty: false };
if (!dryRun) {
  const st = git(['status', '--porcelain']);
  if (st.status !== 0 || st.stdout.trim() !== '') fail(3, '脏树或非 git 仓库拒收退 3');
  anchor = { head: git(['rev-parse', 'HEAD']).stdout.trim(), worktreeHash: git(['rev-parse', 'HEAD^{tree}']).stdout.trim(), isDirty: false };
}

const rawOverride = arg('--raw-report');
let rawText;
if (rawOverride) {
  try { rawText = readFileSync(resolve(rootDir, rawOverride), 'utf8'); } catch { fail(3, 'raw-report 不可读'); }
} else {
  const targetDir = arg('--target', '.');
  // 必须让 biome 遵守 .gitignore：否则它会把 .donegate/ 下的**生成物**（dashboard.html）也算进源码，
  // 2026-11-20 实测这会让 error 从 8 虚报到 19（11 个全是生成 HTML 的 a11y 规则）。
  // 这不是放宽判据——生成物不是源码，本项目所有其它扫描都跳过 .donegate/。
  const r = runCmd(['lint', '--reporter=json', '--vcs-enabled=true', '--vcs-client-kind=git', '--vcs-use-ignore-file=true', targetDir]);
  // biome：找到诊断退 1，干净退 0；其它一律当现场故障（stderr 里那行「报告器为实验特性」是提示，不是错误）
  if (r.error || (r.status !== 0 && r.status !== 1)) fail(3, 'biome lint 执行失败：' + (r.stderr || r.error?.message));
  rawText = r.stdout || '';
}

let parsed;
try { parsed = JSON.parse(rawText); } catch (e) { fail(3, 'biome 输出 JSON 截断或损坏：' + e.message); }
if (!parsed || typeof parsed !== 'object' || !parsed.summary || !Array.isArray(parsed.diagnostics)) {
  fail(3, 'biome 报告缺少 summary / diagnostics 字段');
}

const summary = parsed.summary || {};
const byCategory = {};
const fileSet = new Set();
for (const d of parsed.diagnostics) {
  const cat = String(d.category || 'unknown');
  byCategory[cat] = (byCategory[cat] || 0) + 1;
  const p = d.location && d.location.path ? String(d.location.path) : '';
  if (p) fileSet.add(p);
}

const outPath = resolve(rootDir, arg('--out', '.donegate/adapters/biome/claim.json'));
const outDir = dirname(outPath);
const relPath = (p) => relative(rootDir, p).replace(/\\/g, '/');
const rawPath = join(outDir, 'raw-biome.json'), obsPath = join(outDir, 'observation.json'), anchorPath = join(outDir, 'git-anchor.json');
const rawBuf = Buffer.from(JSON.stringify(parsed, null, 2) + '\n', 'utf8');
const obsObj = {
  errors: Number(summary.errors || 0),
  warnings: Number(summary.warnings || 0),
  infos: Number(summary.infos || 0),
  diagnosticsCount: parsed.diagnostics.length,
  filesWithDiagnostics: fileSet.size,
  byCategory
};
const obsBuf = Buffer.from(JSON.stringify(obsObj, null, 2) + '\n', 'utf8');
const anchorBuf = Buffer.from(JSON.stringify(anchor, null, 2) + '\n', 'utf8');

const claimObj = {
  stage: entry.stage,
  tool: entry.tool,
  version: toolVer,
  role: entry.role || 'soft',
  inputs: [],
  artifacts: [
    { path: relPath(rawPath), sha256: shaBytes(rawBuf), kind: 'biome-raw', bytes: rawBuf.length },
    { path: relPath(obsPath), sha256: shaBytes(obsBuf), kind: 'biome-observation', bytes: obsBuf.length },
    { path: relPath(anchorPath), sha256: shaBytes(anchorBuf), kind: 'git-anchor', bytes: anchorBuf.length }
  ],
  claims: [{
    text: `Biome ${toolVer} 对 ${arg('--target', '.')} 检出 error ${obsObj.errors}、warning ${obsObj.warnings}，涉及 ${obsObj.filesWithDiagnostics} 个文件，明细见 ${relPath(obsPath)}`,
    checkedBy: entry.checkedBy
  }],
  unresolved: [],
  degradedTo: '人工读 diff 并对照 Biome 规则文档逐条确认可疑写法'
};

if (dryRun) { console.log(JSON.stringify({ observation: obsObj, claim: claimObj }, null, 2)); process.exit(0); }
mkdirSync(outDir, { recursive: true });
writeFileSync(rawPath, rawBuf); writeFileSync(obsPath, obsBuf); writeFileSync(anchorPath, anchorBuf);
writeFileSync(outPath, JSON.stringify(claimObj, null, 2) + '\n');
console.log(`产出声明：${relPath(outPath)}（errors=${obsObj.errors}, warnings=${obsObj.warnings}）`);
process.exit(0);
