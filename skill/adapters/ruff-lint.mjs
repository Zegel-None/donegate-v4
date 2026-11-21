// 砂浆适配器 · Ruff Python 静态错误与幻觉符号观测（Mortar Protocol v1.1 · role=soft，零状态/禁词键）
//
// 为什么这块砖值得接：小模型写 Python 极易留下未定义变量幻觉（F821）、缩进/语法截断（invalid-syntax/E999）、
// 可变默认参数（B006）与裸 except（E722）。Ruff 以纯本地确定性 JSON 输出全部诊断。
// 退出码归一化：0 无违规 / 1 有违规 → 落盘九字段并退 0；2 或异常配置/坏 JSON → 退 3；协议违规 → 2。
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
const registryId = arg('--registry-id', 'ruff@stage4');

const regPath = existsSync(join(rootDir, 'adapters.registry.json')) ? join(rootDir, 'adapters.registry.json') : join(REPO, 'adapters.registry.json');
let reg;
try { reg = JSON.parse(readFileSync(regPath, 'utf8')); } catch (e) { fail(2, 'registry 不可读：' + e.message); }
const entry = Array.isArray(reg.adapters) ? reg.adapters.find((a) => a.id === registryId && a.tool === 'ruff') : null;
if (!entry) fail(2, '未登记的 --registry-id：' + registryId);

const binSpec = arg('--bin', 'ruff');
const runCmd = (args) => process.platform === 'win32' && !/[\\/]/.test(binSpec)
  ? spawnSync('cmd.exe', ['/d', '/c', binSpec, ...args], { cwd: rootDir, encoding: 'utf8', timeout: 120000 })
  : spawnSync(binSpec, args, { cwd: rootDir, encoding: 'utf8', timeout: 120000 });

const verR = runCmd(['--version']);
if (verR.error || verR.status !== 0) fail(3, 'ruff 不可用：' + binSpec);
const verMatch = ((verR.stdout || '') + (verR.stderr || '')).match(/(\d+\.\d+\.\d+)/);
if (!verMatch) fail(3, '无法解析 ruff 版本');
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
  const r = runCmd(['check', '--output-format', 'json', targetDir]);
  if (r.error || (r.status !== 0 && r.status !== 1)) fail(3, 'ruff check 执行失败：' + (r.stderr || r.error?.message));
  rawText = r.stdout || '';
}

let parsed;
try { parsed = JSON.parse(rawText); } catch (e) { fail(3, 'ruff 输出 JSON 截断或损坏：' + e.message); }
if (!Array.isArray(parsed)) fail(3, 'ruff 报告顶层必须是诊断数组');

const byRuleCode = {};
const fileSet = new Set();
let syntaxErrorCount = 0;
let undefinedNameCount = 0;
let fixableCount = 0;
for (const item of parsed) {
  if (!item || typeof item !== 'object' || typeof item.message !== 'string' || !item.location) {
    fail(3, 'ruff 诊断条目缺少 message 或 location 字段');
  }
  const code = item.code === null ? 'invalid-syntax' : String(item.code || 'unknown');
  byRuleCode[code] = (byRuleCode[code] || 0) + 1;
  if (code === 'invalid-syntax' || code === 'E999') syntaxErrorCount++;
  if (code === 'F821' || code === 'F822' || code === 'F823') undefinedNameCount++;
  if (item.fix) fixableCount++;
  if (item.filename) fileSet.add(String(item.filename));
}

const outPath = resolve(rootDir, arg('--out', '.donegate/adapters/ruff/claim.json'));
const outDir = dirname(outPath);
const relPath = (p) => relative(rootDir, p).replace(/\\/g, '/');
const rawPath = join(outDir, 'raw-ruff.json'), obsPath = join(outDir, 'observation.json'), anchorPath = join(outDir, 'git-anchor.json');
const rawBuf = Buffer.from(JSON.stringify(parsed, null, 2) + '\n', 'utf8');
const obsObj = {
  violationCount: parsed.length,
  syntaxErrorCount,
  undefinedNameCount,
  fixableCount,
  filesWithViolations: fileSet.size,
  byRuleCode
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
    { path: relPath(rawPath), sha256: shaBytes(rawBuf), kind: 'ruff-raw', bytes: rawBuf.length },
    { path: relPath(obsPath), sha256: shaBytes(obsBuf), kind: 'ruff-observation', bytes: obsBuf.length },
    { path: relPath(anchorPath), sha256: shaBytes(anchorBuf), kind: 'git-anchor', bytes: anchorBuf.length }
  ],
  claims: [{
    text: `Ruff ${toolVer} 对 ${arg('--target', '.')} 检出违规 ${obsObj.violationCount} 条（语法错 ${obsObj.syntaxErrorCount}、未定义名 ${obsObj.undefinedNameCount}），涉及 ${obsObj.filesWithViolations} 个文件，明细见 ${relPath(obsPath)}`,
    checkedBy: entry.checkedBy
  }],
  unresolved: [],
  degradedTo: '使用 python3 -m py_compile 逐文件验语法并人工排查未定义变量与裸 except'
};

if (dryRun) { console.log(JSON.stringify({ observation: obsObj, claim: claimObj }, null, 2)); process.exit(0); }
mkdirSync(outDir, { recursive: true });
writeFileSync(rawPath, rawBuf); writeFileSync(obsPath, obsBuf); writeFileSync(anchorPath, anchorBuf);
writeFileSync(outPath, JSON.stringify(claimObj, null, 2) + '\n');
console.log(`产出声明：${relPath(outPath)}（violations=${obsObj.violationCount}, undefinedName=${obsObj.undefinedNameCount}）`);
process.exit(0);
