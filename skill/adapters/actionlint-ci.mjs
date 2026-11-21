// 砂浆适配器 · actionlint GitHub Actions 工作流静态核查观测（Mortar Protocol v1.1 · role=hard，零状态/禁词键）
//
// 为什么这块砖值得接：小模型编写 CI YAML 时常幻觉出不存在的 Action with 参数、写错 ${{ }} 上下文属性或 needs 依赖。
// actionlint -format '{{json .}}' 输出确定性 JSON 数组；0 无错 / 1 检出错误 → 落盘九字段并退 0；>1 或坏 JSON → 退 3。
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
const registryId = arg('--registry-id', 'actionlint@stage4');

const regPath = existsSync(join(rootDir, 'adapters.registry.json')) ? join(rootDir, 'adapters.registry.json') : join(REPO, 'adapters.registry.json');
let reg;
try { reg = JSON.parse(readFileSync(regPath, 'utf8')); } catch (e) { fail(2, 'registry 不可读：' + e.message); }
const entry = Array.isArray(reg.adapters) ? reg.adapters.find((a) => a.id === registryId && a.tool === 'actionlint') : null;
if (!entry) fail(2, '未登记的 --registry-id：' + registryId);

const binSpec = arg('--bin', 'actionlint');
const runCmd = (args) => process.platform === 'win32' && !/[\\/]/.test(binSpec)
  ? spawnSync('cmd.exe', ['/d', '/c', binSpec, ...args], { cwd: rootDir, encoding: 'utf8', timeout: 120000 })
  : spawnSync(binSpec, args, { cwd: rootDir, encoding: 'utf8', timeout: 120000 });

const verR = runCmd(['-version']);
if (verR.error || verR.status !== 0) fail(3, 'actionlint 不可用：' + binSpec);
const verMatch = ((verR.stdout || '') + (verR.stderr || '')).match(/(\d+\.\d+\.\d+)/);
if (!verMatch) fail(3, '无法解析 actionlint 版本');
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
  const wfDir = join(rootDir, '.github', 'workflows');
  if (!existsSync(wfDir)) fail(3, '目标项目不存在 .github/workflows 目录，无法运行 actionlint');
  const r = runCmd(['-format', '{{json .}}']);
  if (r.error || (r.status !== 0 && r.status !== 1)) fail(3, 'actionlint 执行失败（exit=' + r.status + '）：' + (r.stderr || r.error?.message));
  rawText = (r.stdout || '').trim() || '[]';
}

let parsed;
try { parsed = JSON.parse(rawText); } catch (e) { fail(3, 'actionlint 输出 JSON 截断或损坏：' + e.message); }
if (!Array.isArray(parsed)) fail(3, 'actionlint 报告顶层必须是数组');

const byKind = {};
const fileSet = new Set();
for (const item of parsed) {
  if (!item || typeof item !== 'object' || typeof item.message !== 'string' || typeof item.filepath !== 'string') {
    fail(3, 'actionlint 错误条目缺少 message 或 filepath 字段');
  }
  const kind = String(item.kind || 'unknown');
  byKind[kind] = (byKind[kind] || 0) + 1;
  fileSet.add(item.filepath);
}

const outPath = resolve(rootDir, arg('--out', '.donegate/adapters/actionlint/claim.json'));
const outDir = dirname(outPath);
const relPath = (p) => relative(rootDir, p).replace(/\\/g, '/');
const rawPath = join(outDir, 'raw-actionlint.json'), obsPath = join(outDir, 'observation.json'), anchorPath = join(outDir, 'git-anchor.json');
const rawBuf = Buffer.from(JSON.stringify(parsed, null, 2) + '\n', 'utf8');
const obsObj = {
  errorCount: parsed.length,
  workflowFilesWithErrors: fileSet.size,
  byKind
};
const obsBuf = Buffer.from(JSON.stringify(obsObj, null, 2) + '\n', 'utf8');
const anchorBuf = Buffer.from(JSON.stringify(anchor, null, 2) + '\n', 'utf8');

const claimObj = {
  stage: entry.stage,
  tool: entry.tool,
  version: toolVer,
  role: entry.role || 'hard',
  inputs: [],
  artifacts: [
    { path: relPath(rawPath), sha256: shaBytes(rawBuf), kind: 'actionlint-raw', bytes: rawBuf.length },
    { path: relPath(obsPath), sha256: shaBytes(obsBuf), kind: 'actionlint-observation', bytes: obsBuf.length },
    { path: relPath(anchorPath), sha256: shaBytes(anchorBuf), kind: 'git-anchor', bytes: anchorBuf.length }
  ],
  claims: [{
    text: `actionlint ${toolVer} 检出 GitHub Actions 工作流错误 ${obsObj.errorCount} 处，涉及 ${obsObj.workflowFilesWithErrors} 个文件，明细见 ${relPath(obsPath)}`,
    checkedBy: entry.checkedBy
  }],
  unresolved: [],
  degradedTo: '人工逐行核对 .github/workflows/*.yml 的 Action 参数、表达式与权限配置'
};

if (dryRun) { console.log(JSON.stringify({ observation: obsObj, claim: claimObj }, null, 2)); process.exit(0); }
mkdirSync(outDir, { recursive: true });
writeFileSync(rawPath, rawBuf); writeFileSync(obsPath, obsBuf); writeFileSync(anchorPath, anchorBuf);
writeFileSync(outPath, JSON.stringify(claimObj, null, 2) + '\n');
console.log(`产出声明：${relPath(outPath)}（errors=${obsObj.errorCount}, files=${obsObj.workflowFilesWithErrors}）`);
process.exit(0);
