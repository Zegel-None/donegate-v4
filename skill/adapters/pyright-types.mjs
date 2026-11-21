// 砂浆适配器 · Pyright 跨文件静态类型与属性签名观测（Mortar Protocol v1.1 · role=soft，零状态/禁词键）
//
// 为什么这块砖值得接：单文件 Linter 抓不住小模型跨文件编造方法名（reportAttributeAccessIssue）、
// 传错参数个数或类型（reportCallIssue / reportArgumentType）与缺失导入（reportMissingImports）。
// 退出码归一化：0 无错 / 1 有类型错误 → 落盘九字段并退 0；2/3/4 或坏 JSON → 退 3；协议违规 → 2。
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
const registryId = arg('--registry-id', 'pyright@stage4');

const regPath = existsSync(join(rootDir, 'adapters.registry.json')) ? join(rootDir, 'adapters.registry.json') : join(REPO, 'adapters.registry.json');
let reg;
try { reg = JSON.parse(readFileSync(regPath, 'utf8')); } catch (e) { fail(2, 'registry 不可读：' + e.message); }
const entry = Array.isArray(reg.adapters) ? reg.adapters.find((a) => a.id === registryId && a.tool === 'pyright') : null;
if (!entry) fail(2, '未登记的 --registry-id：' + registryId);

const binSpec = arg('--bin', 'pyright');
const runCmd = (args) => process.platform === 'win32' && !/[\\/]/.test(binSpec)
  ? spawnSync('cmd.exe', ['/d', '/c', binSpec, ...args], { cwd: rootDir, encoding: 'utf8', timeout: 180000 })
  : spawnSync(binSpec, args, { cwd: rootDir, encoding: 'utf8', timeout: 180000 });

const verR = runCmd(['--version']);
if (verR.error || verR.status !== 0) fail(3, 'pyright 不可用：' + binSpec);
const verMatch = ((verR.stdout || '') + (verR.stderr || '')).match(/(\d+\.\d+\.\d+)/);
if (!verMatch) fail(3, '无法解析 pyright 版本');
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
  const r = runCmd(['--outputjson', targetDir]);
  if (r.error || (r.status !== 0 && r.status !== 1)) fail(3, 'pyright 执行失败（exit=' + r.status + '）：' + (r.stderr || r.error?.message));
  rawText = r.stdout || '';
}

let parsed;
try { parsed = JSON.parse(rawText); } catch (e) { fail(3, 'pyright 输出 JSON 截断或损坏：' + e.message); }
if (!parsed || typeof parsed !== 'object' || !parsed.summary || !Array.isArray(parsed.generalDiagnostics)) {
  fail(3, 'pyright 报告缺少 summary 或 generalDiagnostics 字段');
}

const sum = parsed.summary;
if (typeof sum.errorCount !== 'number' || typeof sum.filesAnalyzed !== 'number') {
  fail(3, 'pyright summary 缺少数值型 errorCount / filesAnalyzed');
}

const byRule = {};
const fileSet = new Set();
for (const d of parsed.generalDiagnostics) {
  const rule = d && d.rule ? String(d.rule) : 'unruled';
  byRule[rule] = (byRule[rule] || 0) + 1;
  if (d && d.file) fileSet.add(String(d.file));
}

const outPath = resolve(rootDir, arg('--out', '.donegate/adapters/pyright/claim.json'));
const outDir = dirname(outPath);
const relPath = (p) => relative(rootDir, p).replace(/\\/g, '/');
const rawPath = join(outDir, 'raw-pyright.json'), obsPath = join(outDir, 'observation.json'), anchorPath = join(outDir, 'git-anchor.json');
const rawBuf = Buffer.from(JSON.stringify(parsed, null, 2) + '\n', 'utf8');
const obsObj = {
  filesAnalyzed: Number(sum.filesAnalyzed || 0),
  errorCount: Number(sum.errorCount || 0),
  warningCount: Number(sum.warningCount || 0),
  informationCount: Number(sum.informationCount || 0),
  filesWithDiagnostics: fileSet.size,
  byRule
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
    { path: relPath(rawPath), sha256: shaBytes(rawBuf), kind: 'pyright-raw', bytes: rawBuf.length },
    { path: relPath(obsPath), sha256: shaBytes(obsBuf), kind: 'pyright-observation', bytes: obsBuf.length },
    { path: relPath(anchorPath), sha256: shaBytes(anchorBuf), kind: 'git-anchor', bytes: anchorBuf.length }
  ],
  claims: [{
    text: `Pyright ${toolVer} 分析 ${obsObj.filesAnalyzed} 个文件，检出类型 error ${obsObj.errorCount}、warning ${obsObj.warningCount}，明细见 ${relPath(obsPath)}`,
    checkedBy: entry.checkedBy
  }],
  unresolved: [],
  degradedTo: '人工核对跨文件函数签名、返回类型与对象属性调用关系'
};

if (dryRun) { console.log(JSON.stringify({ observation: obsObj, claim: claimObj }, null, 2)); process.exit(0); }
mkdirSync(outDir, { recursive: true });
writeFileSync(rawPath, rawBuf); writeFileSync(obsPath, obsBuf); writeFileSync(anchorPath, anchorBuf);
writeFileSync(outPath, JSON.stringify(claimObj, null, 2) + '\n');
console.log(`产出声明：${relPath(outPath)}（files=${obsObj.filesAnalyzed}, errors=${obsObj.errorCount}）`);
process.exit(0);
