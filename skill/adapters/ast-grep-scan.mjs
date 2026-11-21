// 砂浆适配器 · ast-grep 结构搜索观测（Mortar Protocol v1.1 · role=soft，零状态/禁词键）
//
// 为什么这块砖值得接：它按语法结构（而不是文本）搜索，能表达「所有 console.log 调用」
// 「所有 == 比较」这类判据关心的形状，且输出带文件与行列。
//
// ⚠ 退出码语义是 grep 式的，与 biome 正好相反：
//     命中 → 退 0；没有命中 → 退 1；其它 → 故障。
//   所以「退 1」在这里等于「干净」，绝不能当事故；把它当故障会让「没发现问题」变成退 3。
//   这条写在这里，防止下一个人凭直觉改回去。
//
// 诚实边界：只检出任一给定模式的结构匹配，**不判断该模式是否代表缺陷**，也不覆盖未指定语言；
//   结论要由判据（模式的语义 + 期望匹配数）来给，不由本适配器的计数直接下结论。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const shaBytes = (buf) => createHash('sha256').update(buf).digest('hex');
const fail = (code, msg) => { console.error(msg); process.exit(code); };
const argv = process.argv.slice(2);
if (argv.includes('--stage') || argv.includes('--checked-by')) fail(2, '协议违规：禁止传入 --stage 或 --checked-by');
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const dryRun = argv.includes('--dry-run');
const rootDir = resolve(arg('--root', process.cwd()));
const registryId = arg('--registry-id', 'ast-grep@stage4');

const regPath = existsSync(join(rootDir, 'adapters.registry.json')) ? join(rootDir, 'adapters.registry.json') : join(REPO, 'adapters.registry.json');
let reg;
try { reg = JSON.parse(readFileSync(regPath, 'utf8')); } catch (e) { fail(2, 'registry 不可读：' + e.message); }
const entry = Array.isArray(reg.adapters) ? reg.adapters.find((a) => a.id === registryId && a.tool === 'ast-grep') : null;
if (!entry) fail(2, '未登记的 --registry-id：' + registryId);

// 显式传空必须当事故：不能悄悄回落默认模式（那会让「配错了」看起来像「跑通了」）
const patIdx = argv.indexOf('--pattern');
const langIdx = argv.indexOf('--lang');
if (patIdx >= 0 && !String(argv[patIdx + 1] || '').trim()) fail(2, '缺少 --pattern（结构搜索必须给出模式，不许回落默认值）');
if (langIdx >= 0 && !String(argv[langIdx + 1] || '').trim()) fail(2, '缺少 --lang');
const pattern = arg('--pattern', 'console.log($$$A)');
const lang = arg('--lang', 'js');
if (!pattern || !pattern.trim()) fail(2, '缺少 --pattern（结构搜索必须给出模式）');
if (!lang || !lang.trim()) fail(2, '缺少 --lang');

const binSpec = arg('--bin', 'ast-grep');
const runCmd = (args) => process.platform === 'win32' && !/[\\/]/.test(binSpec)
  ? spawnSync('cmd.exe', ['/d', '/c', binSpec, ...args], { cwd: rootDir, encoding: 'utf8', timeout: 120000 })
  : spawnSync(binSpec, args, { cwd: rootDir, encoding: 'utf8', timeout: 120000 });

// 版本实时读（`ast-grep --version` 输出形如 "ast-grep 0.51.3"）
const verR = runCmd(['--version']);
if (verR.error || verR.status !== 0) fail(3, 'ast-grep 不可用：' + binSpec);
const verMatch = ((verR.stdout || '') + (verR.stderr || '')).match(/(\d+\.\d+\.\d+)/);
if (!verMatch) fail(3, '无法解析 ast-grep 版本');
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
  const r = runCmd(['run', '--pattern', pattern, '--lang', lang, '--json=pretty', targetDir]);
  // grep 语义：0 = 有命中，1 = 无命中（都算正常产出）；其它 = 故障
  if (r.error || (r.status !== 0 && r.status !== 1)) fail(3, 'ast-grep 执行失败：' + (r.stderr || r.error?.message));
  rawText = r.stdout || '[]';
}

let parsed;
try { parsed = JSON.parse(rawText); } catch (e) { fail(3, 'ast-grep 输出 JSON 截断或损坏：' + e.message); }
if (!Array.isArray(parsed)) fail(3, 'ast-grep 报告不是匹配数组');

const relOf = (abs) => {
  const r = relative(rootDir, String(abs || ''));
  return (r.startsWith('..') ? String(abs || '') : r).split(sep).join('/');
};
const files = new Set();
const sample = [];
for (const m of parsed) {
  const f = relOf(m && m.file);
  if (f) files.add(f);
  if (sample.length < 20) {
    const start = (m && m.range && m.range.start) || {};
    sample.push({ file: f, line: Number(start.line || 0) + 1, column: Number(start.column || 0) + 1, text: String((m && m.text) || '').slice(0, 120) });
  }
}

const outPath = resolve(rootDir, arg('--out', '.donegate/adapters/ast-grep/claim.json'));
const outDir = dirname(outPath);
const relPath = (p) => relative(rootDir, p).replace(/\\/g, '/');
const rawPath = join(outDir, 'raw-ast-grep.json'), obsPath = join(outDir, 'observation.json'), anchorPath = join(outDir, 'git-anchor.json');
const rawBuf = Buffer.from(JSON.stringify(parsed, null, 2) + '\n', 'utf8');
const obsObj = { pattern, lang, matchCount: parsed.length, fileCount: files.size, files: [...files].slice(0, 50), sample };
const obsBuf = Buffer.from(JSON.stringify(obsObj, null, 2) + '\n', 'utf8');
const anchorBuf = Buffer.from(JSON.stringify(anchor, null, 2) + '\n', 'utf8');

const claimObj = {
  stage: entry.stage,
  tool: entry.tool,
  version: toolVer,
  role: entry.role || 'soft',
  inputs: [],
  artifacts: [
    { path: relPath(rawPath), sha256: shaBytes(rawBuf), kind: 'ast-grep-raw', bytes: rawBuf.length },
    { path: relPath(obsPath), sha256: shaBytes(obsBuf), kind: 'ast-grep-observation', bytes: obsBuf.length },
    { path: relPath(anchorPath), sha256: shaBytes(anchorBuf), kind: 'git-anchor', bytes: anchorBuf.length }
  ],
  claims: [{
    text: `ast-grep ${toolVer} 用模式「${pattern}」（lang=${lang}）在 ${files.size} 个文件中检出 ${parsed.length} 处结构匹配，明细见 ${relPath(obsPath)}`,
    checkedBy: entry.checkedBy
  }],
  unresolved: [],
  degradedTo: '人工按同一模式用编辑器正则或读代码逐处确认'
};

if (dryRun) { console.log(JSON.stringify({ observation: obsObj, claim: claimObj }, null, 2)); process.exit(0); }
mkdirSync(outDir, { recursive: true });
writeFileSync(rawPath, rawBuf); writeFileSync(obsPath, obsBuf); writeFileSync(anchorPath, anchorBuf);
writeFileSync(outPath, JSON.stringify(claimObj, null, 2) + '\n');
console.log(`产出声明：${relPath(outPath)}（matches=${parsed.length}, files=${files.size}）`);
process.exit(0);
