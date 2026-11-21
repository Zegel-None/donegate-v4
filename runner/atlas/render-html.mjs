// 谷歌风（Material 3 / Gemini）单文件离线浏览器全景沙盘 HTML 生成器（零 Harness 适配，支持明亮/黑暗模式与一键刷新后台数据）
import { buildViewsScript } from './ui-views.mjs';
import { buildShellScript } from './ui-shell.mjs';

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderAtlasWorkbenchHtml(atlas) {
  const safeJson = JSON.stringify(atlas).replace(/</g, '\\u003c');
  const p = atlas.project || {};
  const wakePrompt = '请帮我运行 node runner/donegate.mjs status --open 启动全景沙盘实时刷新服务并打开浏览器。';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(p.name || '项目')} · 全景功能与进度沙盘</title>
<style>
  :root {
    --bg:#f8fafd; --card:#ffffff; --surface-tonal:#f0f4f9; --border:#dfe4ee;
    --text:#1f1f1f; --muted:#5f6368;
    --primary:#0b57d0; --primary-bg:#d3e3fd; --primary-ink:#041e49;
    --green:#146c2e; --green-bg:#c4eed0;
    --amber:#b06000; --amber-bg:#ffefc3;
    --red:#b3261e; --red-bg:#f9dedc;
    --shadow:0 1px 2px rgba(0,0,0,.05), 0 4px 16px rgba(11,87,208,.04);
  }
  body.dark-mode {
    --bg:#131314; --card:#1e1f20; --surface-tonal:#282a2c; --border:#37393b;
    --text:#e3e3e3; --muted:#9aa0a6;
    --primary:#a8c7fa; --primary-bg:#0842a0; --primary-ink:#d3e3fd;
    --green:#6dd58c; --green-bg:rgba(109,213,140,.16);
    --amber:#fbbc04; --amber-bg:rgba(251,188,4,.16);
    --red:#f28b82; --red-bg:rgba(242,139,130,.18);
    --shadow:0 2px 10px rgba(0,0,0,.35);
  }
  * { box-sizing:border-box; }
  body { margin:0; font-family:"Google Sans","Inter",-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; background:var(--bg); color:var(--text); font-size:14px; line-height:1.55; transition:background .2s,color .2s; }
  header { position:sticky; top:0; z-index:40; background:var(--card); border-bottom:1px solid var(--border); padding:12px 24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; }
  .brand-row { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
  .g-mark { width:32px; height:32px; border-radius:10px; background:var(--primary-bg); color:var(--primary); display:inline-flex; align-items:center; justify-content:center; font-weight:700; font-size:16px; }
  .brand-title { font-size:18px; font-weight:600; letter-spacing:-.2px; }
  .pct-pill { background:var(--green-bg); color:var(--green); padding:3px 12px; border-radius:999px; font-size:12.5px; font-weight:600; }
  .sync-pill { background:var(--surface-tonal); color:var(--muted); padding:3px 11px; border-radius:999px; font-size:12px; }
  .sync-pill.is-live { background:var(--green-bg); color:var(--green); font-weight:600; }
  .header-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .search-pill { padding:8px 16px; border-radius:999px; border:1px solid transparent; background:var(--surface-tonal); color:var(--text); min-width:230px; font-size:13.5px; outline:none; transition:border .15s,background .15s; }
  .search-pill:focus { background:var(--card); border-color:var(--primary); }
  .pill-btn, .chip-btn { padding:8px 15px; border-radius:999px; border:1px solid var(--border); background:var(--card); color:var(--text); font-size:13px; font-weight:500; cursor:pointer; display:inline-flex; align-items:center; gap:6px; transition:.15s; }
  .pill-btn:hover, .chip-btn:hover { background:var(--surface-tonal); }
  .pill-btn.refresh-btn { background:var(--primary-bg); color:var(--primary-ink); border-color:transparent; font-weight:600; }
  .pill-btn.is-active, .chip-btn.is-active { background:var(--primary-bg); color:var(--primary-ink); border-color:var(--primary); font-weight:600; }
  @keyframes dgspin { to { transform:rotate(360deg); } }
  .spin { display:inline-block; animation:dgspin .65s linear infinite; }

  .container { max-width:1460px; margin:0 auto; padding:16px 24px 48px; }
  .guide-strip, .offline-strip { background:var(--surface-tonal); border-radius:16px; padding:10px 16px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:12px; font-size:13px; }
  .offline-strip { display:none; background:var(--amber-bg); color:var(--amber); }
  .kpi-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px; margin-bottom:16px; }
  .kpi-tile { background:var(--card); border-radius:20px; padding:16px 20px; box-shadow:var(--shadow); border:1px solid var(--border); }
  .kpi-num { font-size:24px; font-weight:600; margin:4px 0 2px; letter-spacing:-.3px; }

  .seg-bar { display:inline-flex; flex-wrap:wrap; gap:4px; background:var(--surface-tonal); padding:5px; border-radius:999px; margin-bottom:16px; }
  .seg-tab { padding:8px 18px; border-radius:999px; border:none; background:transparent; color:var(--muted); font-size:13.5px; font-weight:500; cursor:pointer; transition:.15s; }
  .seg-tab.is-active { background:var(--card); color:var(--primary); font-weight:600; box-shadow:0 1px 4px rgba(0,0,0,.08); }

  .workbench { display:grid; grid-template-columns:1.48fr .92fr; gap:18px; align-items:start; }
  @media (max-width:980px) { .workbench { grid-template-columns:1fr; } }
  .surface-card { background:var(--card); border-radius:24px; padding:20px; box-shadow:var(--shadow); border:1px solid var(--border); }
  .drawer-sticky { position:sticky; top:76px; max-height:calc(100vh - 96px); overflow-y:auto; }
  .section-caption, .toolbar-inline { background:var(--surface-tonal); border-radius:14px; padding:10px 14px; margin-bottom:14px; font-size:13px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; }
  .canvas-stage { background:var(--bg); border-radius:18px; border:1px solid var(--border); padding:12px; overflow:auto; margin-bottom:16px; }
  svg { width:100%; display:block; }
  .mm-node { cursor:pointer; }

  .group-surface { border:1px solid var(--border); border-radius:18px; margin-bottom:14px; overflow:hidden; background:var(--card); }
  .group-hd { padding:12px 18px; background:var(--surface-tonal); cursor:pointer; display:flex; justify-content:space-between; align-items:center; }
  .group-title { font-weight:600; font-size:14.5px; }
  .pill-ghost { font-size:12px; color:var(--primary); padding:2px 10px; border-radius:999px; background:var(--card); }
  .card-grid { padding:14px; display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:12px; }
  .item-card { background:var(--surface-tonal); border:1.5px solid transparent; border-radius:16px; padding:13px 15px; cursor:pointer; transition:.15s; }
  .item-card:hover { border-color:var(--primary); }
  .item-card.is-sel { background:var(--primary-bg); border-color:var(--primary); }
  .item-card.is-wild { border-color:var(--border); border-style:dashed; background:var(--card); }
  .card-row { display:flex; justify-content:space-between; align-items:flex-start; gap:8px; }
  .br-tag { margin-top:6px; font-size:12px; color:var(--primary); font-weight:500; }
  .collision-banner { margin-top:8px; padding:8px 11px; border-radius:12px; background:var(--red-bg); color:var(--red); font-size:12.5px; }

  .badge { display:inline-block; padding:3px 10px; border-radius:999px; font-size:12px; font-weight:600; white-space:nowrap; }
  .b-ok { background:var(--green-bg); color:var(--green); }
  .b-warn { background:var(--amber-bg); color:var(--amber); }
  .b-bad { background:var(--red-bg); color:var(--red); }
  .b-wild { background:var(--surface-tonal); color:var(--muted); border:1px dashed var(--muted); }
  .b-todo { background:var(--primary-bg); color:var(--primary-ink); }

  .drawer-title { margin:4px 0 0; font-size:18px; font-weight:600; }
  .explain-card { margin:12px 0 14px; padding:12px 14px; border-radius:14px; background:var(--surface-tonal); font-size:13.5px; }
  .ai-action-card { border-radius:18px; padding:14px 16px; background:var(--primary-bg); color:var(--primary-ink); margin-bottom:16px; }
  .ai-caption { font-size:12.5px; font-weight:600; margin-bottom:6px; opacity:.9; }
  .prompt-box { background:var(--card); color:var(--text); border-radius:12px; padding:10px 12px; font-size:13px; margin-bottom:10px; }
  .primary-pill-btn { width:100%; padding:10px 16px; border-radius:999px; border:none; background:var(--primary); color:var(--card); font-size:14px; font-weight:600; cursor:pointer; }
  .rel-card { background:var(--surface-tonal); border-radius:16px; padding:12px 15px; margin-bottom:14px; font-size:13.5px; }
  .rel-card a { color:var(--primary); text-decoration:none; font-weight:500; }
  .tech-fold { border:1px solid var(--border); border-radius:14px; padding:10px 14px; background:var(--surface-tonal); }
  .tech-fold summary { cursor:pointer; font-weight:600; color:var(--muted); font-size:12.5px; }
  .mono-list { margin-top:10px; font-family:Consolas,Menlo,monospace; font-size:12px; line-height:1.65; word-break:break-all; }
  .mono { font-family:Consolas,Menlo,monospace; font-size:12px; }
  .muted { color:var(--muted); font-size:12.5px; }
  .filter-bar { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px; }
  .g-table { width:100%; border-collapse:collapse; font-size:13.5px; }
  .g-table th, .g-table td { padding:11px 12px; border-bottom:1px solid var(--border); text-align:left; }
  .g-table tr { cursor:pointer; }
  .g-table tr.sel-row { background:var(--primary-bg); }
  .empty-box { padding:32px; text-align:center; color:var(--muted); background:var(--surface-tonal); border-radius:16px; }
  #snack { position:fixed; bottom:24px; left:50%; transform:translateX(-50%); background:#323232; color:#fff; padding:10px 22px; border-radius:999px; font-size:13.5px; font-weight:500; opacity:0; pointer-events:none; transition:.22s; z-index:99; box-shadow:0 4px 14px rgba(0,0,0,.22); }
  #snack.show { opacity:1; }
</style>
</head>
<body>
<header>
  <div class="brand-row">
    <span class="g-mark">◈</span>
    <div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span class="brand-title">${escapeHtml(p.name || '项目')} 全景沙盘</span>
        <span class="pct-pill" id="pct-badge">验收进度 0%</span>
        <span class="sync-pill" id="sync-pill">本地快照</span>
      </div>
      <div class="muted" id="proj-summary"></div>
    </div>
  </div>
  <div class="header-actions">
    <input type="search" class="search-pill" id="q" placeholder="搜索功能、网页、支线…" oninput="render()" />
    <button type="button" class="pill-btn refresh-btn" id="btn-refresh" onclick="refreshBackendData()"><span id="refresh-icon">↻</span> 刷新最新数据</button>
    <button type="button" class="pill-btn" id="btn-theme" onclick="toggleTheme()">☾ 切换黑暗模式</button>
    <button type="button" class="pill-btn" id="btn-dev" onclick="toggleDevMode()">开发者细节</button>
  </div>
</header>

<div class="container">
  <div class="offline-strip" id="offline-guide">
    <span>当前打开的是静态快照文件。想点「刷新」直接重扫项目代码？点右边复制一句话发给 AI 开启实时同步服务：</span>
    <button type="button" class="chip-btn" onclick="copyTextSafe('${wakePrompt}', this)">复制开启实时刷新指令</button>
  </div>
  <div class="guide-strip" id="onboard-bar">
    <span><b>三步上手：</b>① 点左侧任意功能查看白话说明 → ② 遇到「还没加保护」或「支线撞车」，点右侧蓝按钮复制一句话发给 AI → ③ AI 改完代码后点右上角<b>「↻ 刷新最新数据」</b>即时更新。</span>
    <button type="button" class="chip-btn" onclick="dismissGuide()">我知道了</button>
  </div>

  <div class="kpi-grid" id="kpi-root"></div>

  <div class="seg-bar" role="tablist">
    <button type="button" class="seg-tab is-active" data-tab="mindmap" onclick="switchTab('mindmap')">1. 项目有哪些功能</button>
    <button type="button" class="seg-tab" data-tab="arch" onclick="switchTab('arch')">2. 功能怎么串起来的</button>
    <button type="button" class="seg-tab" data-tab="branches" onclick="switchTab('branches')">3. 支线进度与撞车提醒</button>
    <button type="button" class="seg-tab" data-tab="ledger" onclick="switchTab('ledger')">4. 验收体检单</button>
  </div>

  <div class="workbench">
    <div class="surface-card" id="stage"></div>
    <div class="surface-card drawer-sticky" id="drawer"></div>
  </div>
</div>
<div id="snack"></div>

<script>
let ATLAS = ${safeJson};
${buildViewsScript()}
${buildShellScript()}
</script>
</body>
</html>`;
}
