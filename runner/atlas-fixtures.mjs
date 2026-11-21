// 全栈项目活体全景沙盘（Project Atlas）端到端自检夹具：覆盖 TS/Next + Python/FastAPI + 跨栈桥接 + 撞车雷达 + 明暗主题 + 实时刷新服务
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createChecks } from '../skill/assert.mjs';
import { dispatchCommand } from './donegate.mjs';
import { buildProjectAtlas } from './atlas/assemble-atlas.mjs';
import { startAtlasHttpServer } from './atlas/serve-atlas.mjs';
import { exportDashboardHtml } from './core/dashboard.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const c = createChecks();
const tmp = mkdtempSync(join(tmpdir(), 'dg-atlas-e2e-'));

function git(cwd, args, extraEnv = {}) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', env: { ...process.env, ...extraEnv } });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return (r.stdout || '').trim();
}

try {
  // 1. 构造含 Next.js 前端 + FastAPI 后端 + 双语言 CLI + OpenSpec + Beads + 多支线撞车/休眠的真实项目
  const proj = join(tmp, 'fullstack-shop');
  mkdirSync(proj, { recursive: true });
  dispatchCommand(['init', '.'], proj);
  writeFileSync(join(proj, '.gitignore'), '.donegate/\n');
  writeFileSync(join(proj, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { baseUrl: '.', paths: { '@/*': ['apps/web/*'] } }
  }, null, 2));
  writeFileSync(join(proj, 'package.json'), JSON.stringify({
    name: 'fullstack-shop',
    bin: { 'shop-sync': './packages/cli/sync.mjs' }
  }, null, 2));
  writeFileSync(join(proj, 'pyproject.toml'), [
    '[project]',
    'name = "shop-backend"',
    '[project.scripts]',
    'export-csv = "services.cli.legacy_csv:run_export"'
  ].join('\n') + '\n');

  mkdirSync(join(proj, 'apps/web/lib'), { recursive: true });
  mkdirSync(join(proj, 'apps/web/app/checkout'), { recursive: true });
  writeFileSync(join(proj, 'apps/web/lib/http.ts'), '// 统一网络请求封装\nexport async function apiPost(url: string) { return fetch(url); }\n');
  writeFileSync(join(proj, 'apps/web/app/checkout/page.tsx'), [
    'import { apiPost } from "@/lib/http";',
    'export default function CheckoutPage(orderId: string) {',
    '  fetch(`/api/v1/orders/${orderId}`);',
    '  apiPost("/api/v1/orders");',
    '  return <main><h1>确认结账付款</h1></main>;',
    '}'
  ].join('\n') + '\n');

  mkdirSync(join(proj, 'services/core'), { recursive: true });
  mkdirSync(join(proj, 'services/api'), { recursive: true });
  mkdirSync(join(proj, 'services/cli'), { recursive: true });
  writeFileSync(join(proj, 'services/core/__init__.py'), '');
  writeFileSync(join(proj, 'services/core/ledger.py'), '"""账本清结算核心"""\ndef append_entry(amount: int) -> bool:\n    return amount > 0\n');
  writeFileSync(join(proj, 'services/api/orders.py'), [
    'from fastapi import APIRouter',
    'from ..core.ledger import append_entry',
    'router = APIRouter(prefix="/api/v1")',
    '@router.post("/orders", summary="提交新订单")',
    'async def create_order():',
    '    return append_entry(100)',
    '@router.get("/orders/{order_id}")',
    'def get_order_detail(order_id: str):',
    '    """查询单笔订单详情"""',
    '    return {"id": order_id}'
  ].join('\n') + '\n');

  writeFileSync(join(proj, 'services/cli/legacy_csv.py'), [
    '# 历史账单表格导出工具',
    'from services.core.ledger import append_entry',
    'def run_export():',
    '    return append_entry(1)'
  ].join('\n') + '\n');

  mkdirSync(join(proj, 'packages/cli'), { recursive: true });
  writeFileSync(join(proj, 'packages/cli/sync.mjs'), '// 每日订单自动对账脚本\nexport function syncOrders() { return true; }\n');

  mkdirSync(join(proj, 'openspec/specs/checkout'), { recursive: true });
  writeFileSync(join(proj, 'openspec/specs/checkout/spec.md'), '# 结账与支付主流程\n');
  mkdirSync(join(proj, 'openspec/changes/partial-refund'), { recursive: true });
  writeFileSync(join(proj, 'openspec/changes/partial-refund/proposal.md'), '# 支持订单部分退款\n');
  mkdirSync(join(proj, '.beads'), { recursive: true });
  writeFileSync(join(proj, '.beads/issues.jsonl'), JSON.stringify({ id: 'bd-12', title: '核对退款幂等性', status: 'open' }) + '\n');

  dispatchCommand(['contract', 'new', 'shop-main', '--title', '商城核心链路', '--scope', 'apps/web/,services/api/,services/core/,packages/cli/'], proj);

  git(proj, ['init', '-q', '-b', 'main']);
  git(proj, ['config', 'user.email', 'dev@local']);
  git(proj, ['config', 'user.name', 'Dev']);
  git(proj, ['add', '.']);
  git(proj, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init main']);

  git(proj, ['checkout', '-q', '-b', 'feat/card-pay']);
  writeFileSync(join(proj, 'services/api/orders.py'), readFileSync(join(proj, 'services/api/orders.py'), 'utf8') + '\n# card pay hook\n');
  git(proj, ['add', '.']);
  git(proj, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'add card pay']);

  git(proj, ['checkout', '-q', 'main']);
  git(proj, ['checkout', '-q', '-b', 'feat/refund-v2']);
  writeFileSync(join(proj, 'services/api/orders.py'), readFileSync(join(proj, 'services/api/orders.py'), 'utf8') + '\n# refund v2 hook\n');
  git(proj, ['add', '.']);
  git(proj, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'add refund v2']);

  git(proj, ['checkout', '-q', 'main']);
  git(proj, ['checkout', '-q', '-b', 'exp/old-csv']);
  writeFileSync(join(proj, 'services/cli/legacy_csv.py'), readFileSync(join(proj, 'services/cli/legacy_csv.py'), 'utf8') + '\n# wip csv\n');
  git(proj, ['add', '.']);
  const pastIso = new Date(Date.now() - 20 * 86400000).toISOString();
  git(proj, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'wip csv export'], {
    GIT_AUTHOR_DATE: pastIso,
    GIT_COMMITTER_DATE: pastIso
  });
  git(proj, ['checkout', '-q', 'main']);

  // 2. 执行全景盘点与断言
  const atlas = buildProjectAtlas(proj);

  const epCheckout = atlas.entrypoints.find((e) => e.kind === 'web-page' && e.routePath === '/checkout');
  c.check('自动提取 Next.js 页面路由与 <h1> 大白话标题',
    Boolean(epCheckout && epCheckout.humanTitle === '确认结账付款'), JSON.stringify(epCheckout));

  const epPostOrder = atlas.entrypoints.find((e) => e.kind === 'fastapi-route' && e.routePath === '/api/v1/orders');
  const epGetOrder = atlas.entrypoints.find((e) => e.kind === 'fastapi-route' && e.routePath === '/api/v1/orders/{order_id}');
  c.check('自动拼合 FastAPI prefix 路由并提取 summary 与 docstring 白话标题',
    Boolean(epPostOrder?.humanTitle === '提交新订单' && epGetOrder?.humanTitle === '查询单笔订单详情'));

  const hasBinCli = atlas.entrypoints.some((e) => e.kind === 'node-cli' && e.id === 'ep:bin:shop-sync');
  const hasPyCli = atlas.entrypoints.some((e) => e.kind === 'py-cli' && e.id === 'ep:pyscript:export-csv');
  c.check('同时识别 package.json bin 与 pyproject.toml scripts 命令行入口', hasBinCli && hasPyCli);

  const hasTsAliasEdge = atlas.edges.some((e) => e.from === 'mod:apps/web/app/checkout/page.tsx' && e.to === 'mod:apps/web/lib/http.ts');
  const hasHttpBridge = atlas.edges.some((e) => e.kind === 'http-bridge' && e.from === 'mod:apps/web/app/checkout/page.tsx' && e.to === 'mod:services/api/orders.py');
  const hasPyRelEdge = atlas.edges.some((e) => e.kind === 'py-import' && e.from === 'mod:services/api/orders.py' && e.to === 'mod:services/core/ledger.py');
  c.check('打通 TS @/ 别名、前端到 FastAPI 跨语言 HTTP 桥接与 Python 相对包导入完整调用链',
    hasTsAliasEdge && hasHttpBridge && hasPyRelEdge);

  const wildMod = atlas.modules.find((m) => m.path === 'services/cli/legacy_csv.py');
  c.check('未挂契约模块自动标为「还没加保护」并生成自然语言 AI 补保护指令',
    Boolean(wildMod && wildMod.isWild && wildMod.vibeLabel === '还没加保护' && wildMod.aiPrompt.includes('services/cli/legacy_csv.py')));

  const brCard = atlas.branches.find((b) => b.name === 'feat/card-pay');
  const brCsv = atlas.branches.find((b) => b.name === 'exp/old-csv');
  c.check('Git 支线雷达精准检出跨支线撞车（orders.py）与 20 天停工搁置支线',
    Boolean(brCard?.status === 'collision-warn' && brCard.collidesWith.some((x) => x.branch === 'feat/refund-v2' && x.files.includes('services/api/orders.py')) && brCsv?.status === 'dormant' && brCsv.idleDays >= 19));

  c.check('自动汇聚 OpenSpec 已沉淀规格、在研变更提案与 Beads 待办任务',
    atlas.specs.settled.length === 1 && atlas.specs.activeChanges.length === 1 && atlas.specs.beadsOpen.length === 1);

  // 3. 核验谷歌风单文件离线 HTML（零外网链接 + 明亮/黑暗模式切换 + 刷新按钮 + 白话四视图 + 折叠技术细节）
  const stHtml = dispatchCommand(['status', '--html', '.donegate/dashboard.html'], proj);
  const htmlPath = join(proj, '.donegate', 'dashboard.html');
  const html = existsSync(htmlPath) ? readFileSync(htmlPath, 'utf8') : '';
  const hasExternalUrl = /<(?:script|link|img)\b[^>]*(?:src|href)\s*=\s*['"]https?:\/\//i.test(html);
  c.check('生成谷歌风零外网单文件 HTML（含明亮/黑暗模式切换、刷新按钮、白话四视图与折叠技术层）',
    stHtml.exitCode === 0 &&
    !hasExternalUrl &&
    html.includes('body.dark-mode') &&
    html.includes('toggleTheme()') &&
    html.includes('refreshBackendData()') &&
    html.includes('刷新最新数据') &&
    html.includes('1. 项目有哪些功能') &&
    html.includes('复制这句话发给 AI 处理') &&
    html.includes('展开开发者技术细节') &&
    existsSync(join(proj, '.donegate/atlas.json')) &&
    existsSync(join(proj, '.donegate/project.c4')));

  // 4. 真测「刷新最新数据」后台 API：新增代码文件后 POST /api/atlas/refresh 立即同步最新状态并回写磁盘
  const srvInfo = await startAtlasHttpServer(proj, { port: 0, idleExitSec: 30 });
  try {
    const beforeCount = atlas.project.moduleCount;
    writeFileSync(join(proj, 'services/api/coupons.py'), [
      'from fastapi import APIRouter',
      'router = APIRouter(prefix="/api/v1")',
      '@router.post("/coupons", summary="发放优惠券")',
      'def issue_coupon():',
      '    return {"issued": True}'
    ].join('\n') + '\n');
    const resp = await fetch(`${srvInfo.url}api/atlas/refresh`, { method: 'POST' });
    const refreshed = await resp.json();
    const diskHtmlAfter = readFileSync(htmlPath, 'utf8');
    c.check('点击「刷新最新数据」触发后台重扫全仓，新增接口即时入账并同步落盘',
      Boolean(
        resp.ok &&
        refreshed.ok &&
        refreshed.atlas.project.moduleCount === beforeCount + 1 &&
        refreshed.atlas.entrypoints.some((e) => e.humanTitle === '发放优惠券') &&
        diskHtmlAfter.includes('发放优惠券')
      ));
  } finally {
    srvInfo.server.close();
  }

  // 5. 本仓自举导出冒烟
  const selfOut = join(tmp, 'self-dashboard.html');
  const selfRes = exportDashboardHtml(REPO, selfOut);
  c.check('本仓自举导出离线全景沙盘 HTML 成功', selfRes.ok && existsSync(selfOut));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

c.summary('Project Atlas 全栈全景沙盘端到端自检');
process.exit(c.bad > 0 ? 1 : 0);
