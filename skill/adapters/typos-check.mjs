// 砂浆适配器 · typos 源码标识符与配置键拼写幻觉观测（Mortar Protocol v1.1 · role=soft，零状态/禁词键）
//
// 为什么这块砖值得接：小模型与量化模型极易发生 Token 滑移（如把 retrieve 拼成 retrive、environment 拼成 enviroment），
// 导致跨模块标识符、JSON 配置键名静默失配。typos 原生按驼峰/下划线分词并以 --format json 输出 JSONL。
// 退出码归一化（见 crate-ci/typos 官方规范）：0 无拼写错 / 2 检出拼写错 → 落盘九字段并退 0；其余退出码或坏 JSONL → 退 3。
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
const registryId = arg('--registry-id', 'typos@stage4');

const regPath = existsSync(join(rootDir, 'adapters.registry.json')) ? join(rootDir, 'adapters.registry.json') : join(REPO, 'adapters.registry.json');
let reg;
try { reg = JSON.parse(readFileSync(regPath, 'utf8')); } catch (e) { fail(2, 'registry 不可读：' + e.message); }
const entry = Array.isArray(reg.adapters) ? reg.adapters.find((a) => a.id === registryId && a.tool === 'typos') : null;
if (!entry) fail(2, '未登记的 --registry-id：' + registryId);

const binSpec = arg('--bin', 'typos');
const runCmd = (args) => process.platform === 'win32' && !/[\\/]/.test(binSpec)
  ? spawnSync('cmd.exe', ['/d', '/c', binSpec, ...args], { cwd: rootDir, encoding: 'utf8', timeout: 120000 })
  : spawnSync(binSpec, args, { cwd: rootDir, encoding: 'utf8', timeout: 120000 });

const verR = runCmd(['--version']);
if (verR.error || verR.status !== 0) fail(3, 'typos 不可用：' + binSpec);
const verMatch = ((verR.stdout || '') + (verR.stderr || '')).match(/(\d+\.\d+\.\d+)/);
if (!verMatch) fail(3, '无法解析 typos 版本');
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
  const r = runCmd(['--format', 'json', targetDir]);
  if (r.error || (r.status !== 0 && r.status !== 2)) fail(3, 'typos 执行失败（exit=' + r.status + '）：' + (r.stderr || r.error?.message));
  rawText = r.stdout || '';
}

const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const records = [];
const fileSet = new Set();
const byTypo = {};
for (const [idx, line] of lines.entries()) {
  let obj;
  try { obj = JSON.parse(line); } catch (e) { fail(3, `typos 输出第 ${idx + 1} 行 JSONL 截断或损坏：${e.message}`); }
  if (!obj || typeof obj !== 'object' || typeof obj.type !== 'string') {
    fail(3, `typos 输出第 ${idx + 1} 行缺少 type 字段`);
  }
  records.push(obj);
  if (obj.type === 'typo') {
    if (typeof obj.typo !== 'string' || !Array.isArray(obj.corrections)) {
      fail(3, `typos 第 ${idx + 1} 行 typo 记录缺少 typo 或 corrections 数组`);
    }
    if (obj.path) fileSet.add(String(obj.path));
    byTypo[obj.typo] = (byTypo[obj.typo] || 0) + 1;
  }
}

const typoItems = records.filter((r) => r.type === 'typo');
const outPath = resolve(rootDir, arg('--out', '.donegate/adapters/typos/claim.json'));
const outDir = dirname(outPath);
const relPath = (p) => relative(rootDir, p).replace(/\\/g, '/');
const rawPath = join(outDir, 'raw-typos.jsonl'), obsPath = join(outDir, 'observation.json'), anchorPath = join(outDir, 'git-anchor.json');
const rawBuf = Buffer.from(lines.length ? lines.join('\n') + '\n' : '', 'utf8');
const obsObj = {
  typoCount: typoItems.length,
  filesWithTypos: fileSet.size,
  byTypo,
  sampleFindings: typoItems.slice(0, 20).map((t) => ({
    path: t.path || '',
    lineNum: Number(t.line_num || 0),
    typo: t.typo,
    corrections: t.corrections
  }))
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
    { path: relPath(rawPath), sha256: shaBytes(rawBuf), kind: 'typos-raw', bytes: rawBuf.length },
    { path: relPath(obsPath), sha256: shaBytes(obsBuf), kind: 'typos-observation', bytes: obsBuf.length },
    { path: relPath(anchorPath), sha256: shaBytes(anchorBuf), kind: 'git-anchor', bytes: anchorBuf.length }
  ],
  claims: [{
    text: `typos ${toolVer} 对 ${arg('--target', '.')} 检出拼写疑似项 ${obsObj.typoCount} 处，涉及 ${obsObj.filesWithTypos} 个文件，明细见 ${relPath(obsPath)}`,
    checkedBy: entry.checkedBy
  }],
  unresolved: [],
  degradedTo: '人工审查新增标识符、配置键名与错误提示是否存在拼写滑移'
};

if (dryRun) { console.log(JSON.stringify({ observation: obsObj, claim: claimObj }, null, 2)); process.exit(0); }
mkdirSync(outDir, { recursive: true });
writeFileSync(rawPath, rawBuf); writeFileSync(obsPath, obsBuf); writeFileSync(anchorPath, anchorBuf);
writeFileSync(outPath, JSON.stringify(claimObj, null, 2) + '\n');
console.log(`产出声明：${relPath(outPath)}（typos=${obsObj.typoCount}, files=${obsObj.filesWithTypos}）`);
process.exit(0);
