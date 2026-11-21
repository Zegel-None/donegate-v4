// 单文件离线交互式全景看板生成器（零第三方依赖，支持超大型多模块项目）
// 特性：默认按状态分组折叠、全局搜索与过滤、三色依赖图（实线/虚线/红线）、
//       点击节点 1-Hop 局部聚焦（#focus=<id> 深链）、右侧详情抽屉（含判据/防假绿/漏网/补充条目）。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { computeProjectStatus } from './gates.mjs';
import { readMaybe } from '../../skill/io.mjs';

function loadEscapesSafe(projectRoot) {
  const p = join(projectRoot, '.donegate', 'escapes.jsonl');
  if (!existsSync(p)) return [];
  const out = [];
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try { out.push(JSON.parse(t)); } catch { /* ignore */ }
  }
  return out;
}

function loadNotesSafe(projectRoot) {
  const p = join(projectRoot, '.donegate', 'notes.jsonl');
  if (!existsSync(p)) return [];
  const out = [];
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try { out.push(JSON.parse(t)); } catch { /* ignore */ }
  }
  return out;
}

function computeSimplePct(st, contractList) {
  const active = contractList.filter((c) => !c.retired);
  if (active.length === 0) return st ? 5 : 0;
  let sum = 0;
  for (const c of active) {
    const obs = c.obligations || [];
    if (obs.length === 0) continue;
    const passed = obs.filter((o) => o.state === '通过').length;
    sum += (c.frozen ? 0.2 : 0) + 0.8 * (passed / obs.length);
  }
  return Math.min(100, Math.round(10 + 80 * (sum / active.length)));
}

export function buildDashboardPayload(projectRoot, opts = {}) {
  const st = opts.statusData || computeProjectStatus(projectRoot);
  const intent = readMaybe(join(projectRoot, 'INTENT.md')) || '';
  const constraints = readMaybe(join(projectRoot, 'CONSTRAINTS.md')) || '';
  const rawMap = new Map((st.contracts || []).map((c) => [c.id, c]));
  const chainEntries = st.chainRes?.ok ? st.chainRes.entries : [];

  const contracts = (st.contractSummaries || []).map((cs) => {
    const raw = rawMap.get(cs.id) || {};
    const obs = (cs.obligations || []).map((o) => {
      const ro = (raw.obligations || []).find((x) => x.id === o.id) || {};
      return {
        id: o.id,
        claim: ro.claim || o.id,
        kind: o.kind,
        command: ro.command || '',
        scope: ro.scope || '',
        state: o.state,
        subclass: o.subclass || '',
        subclassLabel: o.subclassLabel || '',
        teeth: o.teeth || 'none',
        pendingRecheck: Boolean(o.pendingRecheck),
        reason: o.reason || ''
      };
    });
    const frozen = obs.length > 0 && (raw.obligations || []).every((o) => Boolean(o.frozenHash && o.signedBy));
    const verifiedPass = chainEntries.some((e) => e.kind === 'verify-result' && e.contractId === cs.id && e.result === 'pass');
    return {
      id: cs.id,
      title: cs.title || cs.id,
      why: raw.why || '',
      scope: Array.isArray(raw.scope) ? raw.scope : [],
      dependsOn: Array.isArray(raw.dependsOn) ? raw.dependsOn : [],
      retired: Boolean(raw.retired),
      state: cs.state,
      cleared: Boolean(cs.cleared),
      signedOff: Boolean(cs.signedOff),
      frozen,
      verifiedPass,
      passTrusted: cs.passTrusted,
      passTotal: cs.passTotal,
      obligations: obs
    };
  });

  // Edges: fallback to declared dependsOn if caller didn't precompute 3-color edges
  let edges = opts.edges || null;
  if (!edges) {
    const dashed = [];
    for (const c of contracts) {
      if (c.retired) continue;
      for (const dep of c.dependsOn) dashed.push({ from: c.id, to: dep });
    }
    edges = { solid: [], dashed, red: [], invisible: 0 };
  }

  return {
    generatedAt: new Date().toISOString(),
    projectSummary: (intent.split(/\r?\n/).find((l) => l.trim() && !l.startsWith('#') && !l.startsWith('（')) || 'DoneGate 项目全景看板').trim(),
    constraintsCount: constraints.split(/\r?\n/).filter((l) => /^(不许|必须)/.test(l.trim())).length,
    totalPct: opts.totalPct ?? computeSimplePct(st, contracts),
    ledger: st.ledger,
    humanStats: st.humanStats,
    contracts,
    functions: (st.functions || []).map((f) => ({ id: f.id, title: f.title || f.id, contracts: f.contracts || [], after: f.after || [] })),
    edges,
    escapes: loadEscapesSafe(projectRoot),
    notes: loadNotesSafe(projectRoot)
  };
}

export function renderDashboardHtml(payload) {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>DoneGate 全景看板</title>
<style>
  :root {
    --bg:#0b1120; --card:#131d31; --card2:#1b2842; --border:#2b3b5c;
    --text:#f1f5f9; --muted:#94a3b8; --green:#22c55e; --amber:#f59e0b; --red:#ef4444; --blue:#38bdf8;
  }
  * { box-sizing:border-box; }
  body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; background:var(--bg); color:var(--text); font-size:13.5px; }
  header { padding:14px 20px; background:var(--card); border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; position:sticky; top:0; z-index:20; }
  .title { font-size:17px; font-weight:700; display:flex; align-items:center; gap:10px; }
  .pct-pill { background:rgba(34,197,94,.16); color:#86efac; border:1px solid rgba(34,197,94,.4); padding:3px 10px; border-radius:999px; font-weight:700; font-family:Consolas,monospace; }
  .stats { display:flex; gap:8px; flex-wrap:wrap; font-size:12px; }
  .chip { padding:3px 9px; border-radius:6px; background:var(--card2); border:1px solid var(--border); }
  .chip.ok { border-color:rgba(34,197,94,.5); color:#86efac; }
  .chip.bad { border-color:rgba(239,68,68,.5); color:#fca5a5; }
  .chip.warn { border-color:rgba(245,158,11,.5); color:#fcd34d; }

  .toolbar { padding:12px 20px; display:flex; gap:8px; flex-wrap:wrap; align-items:center; border-bottom:1px solid var(--border); background:#0e1729; }
  input[type=search] { padding:7px 12px; border-radius:8px; border:1px solid var(--border); background:var(--card); color:var(--text); min-width:240px; font-size:13px; }
  button { padding:6px 12px; border-radius:8px; border:1px solid var(--border); background:var(--card2); color:var(--text); cursor:pointer; font-size:12.5px; }
  button.active { background:rgba(56,189,248,.18); border-color:var(--blue); color:var(--blue); font-weight:600; }

  main { display:grid; grid-template-columns:1.25fr .95fr; gap:14px; padding:16px 20px 40px; max-width:1440px; margin:0 auto; }
  @media (max-width:960px) { main { grid-template-columns:1fr; } }
  .panel { background:var(--card); border:1px solid var(--border); border-radius:12px; overflow:hidden; }
  .panel-hd { padding:10px 14px; background:var(--card2); border-bottom:1px solid var(--border); font-weight:600; display:flex; justify-content:space-between; align-items:center; }

  .graph-box { padding:10px; min-height:240px; background:#090f1d; overflow:auto; }
  svg { width:100%; height:240px; display:block; }
  .group { border-bottom:1px solid var(--border); }
  .group-hd { padding:10px 14px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,.02); font-weight:600; }
  .group-hd:hover { background:rgba(255,255,255,.05); }
  .group-body { padding:8px 12px 12px; display:grid; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); gap:8px; }
  .group.collapsed .group-body { display:none; }

  .node-card { background:var(--card2); border:1px solid var(--border); border-radius:9px; padding:9px 11px; cursor:pointer; transition:.15s; }
  .node-card:hover { border-color:var(--blue); }
  .node-card.selected { border-color:var(--blue); box-shadow:0 0 0 2px rgba(56,189,248,.28); }
  .node-card.dimmed { opacity:.35; }
  .node-title { font-weight:600; margin-bottom:4px; display:flex; justify-content:space-between; gap:6px; }
  .node-meta { font-size:12px; color:var(--muted); }

  .drawer { padding:14px; max-height:calc(100vh - 160px); overflow-y:auto; position:sticky; top:86px; }
  .ob-row { background:var(--card2); border-radius:8px; padding:8px 10px; margin-bottom:7px; border-left:3px solid var(--muted); font-size:12.5px; }
  .ob-row.ok { border-left-color:var(--green); }
  .ob-row.bad { border-left-color:var(--red); }
  .ob-row.warn { border-left-color:var(--amber); }
  code { background:#080d1a; padding:1px 5px; border-radius:4px; color:#7dd3fc; font-size:12px; }
  .muted { color:var(--muted); }
</style>
</head>
<body>
<header>
  <div>
    <div class="title">📊 DoneGate 全景看板 <span class="pct-pill" id="pct-pill">0%</span></div>
    <div class="muted" id="proj-sub" style="font-size:12px;margin-top:2px"></div>
  </div>
  <div class="stats" id="top-stats"></div>
</header>

<div class="toolbar">
  <input type="search" id="q" placeholder="搜索模块名 / id / scope / 判据关键词…" oninput="render()" />
  <button class="active" data-filter="all" onclick="setFilter('all',this)">全部</button>
  <button data-filter="bad" onclick="setFilter('bad',this)">❌ 未过/异常</button>
  <button data-filter="warn" onclick="setFilter('warn',this)">⚠️ 待重验/过期</button>
  <button data-filter="todo" onclick="setFilter('todo',this)">⏳ 待做/未定</button>
  <button data-filter="ok" onclick="setFilter('ok',this)">✅ 已全绿</button>
  <span style="flex:1"></span>
  <button onclick="toggleAll(false)">展开全部</button>
  <button onclick="toggleAll(true)">折叠全部</button>
  <button id="btn-unfocus" style="display:none" onclick="focusNode(null)">退出 1-Hop 聚焦</button>
</div>

<main>
  <div style="display:flex;flex-direction:column;gap:14px">
    <div class="panel">
      <div class="panel-hd"><span>1-Hop 模块依赖图（实线=已接通 / 虚线=未接通 / 红线=越界）</span><span class="muted" id="graph-hint" style="font-size:12px">点击节点即可聚焦上下游</span></div>
      <div class="graph-box"><svg id="svg"></svg></div>
    </div>
    <div class="panel">
      <div class="panel-hd"><span>全部模块分组（超大型项目默认折叠已通过组）</span><span class="muted" id="count-hint" style="font-size:12px"></span></div>
      <div id="groups"></div>
    </div>
  </div>

  <div class="panel">
    <div class="panel-hd"><span>模块详情抽屉</span><span class="muted" id="focus-badge" style="font-size:12px"></span></div>
    <div class="drawer" id="drawer"><div class="muted">点击左侧任意模块卡片或图节点，在此查看完整范围、每条判据、防假绿状态与深链。</div></div>
  </div>
</main>

<script>
const DATA = ${safeJson};
let filterMode = 'all';
let focusId = null;
const collapsed = new Set(['done']); // 默认折叠已通过组，优先暴露问题

function bucket(c) {
  if (c.retired) return 'retired';
  if (c.state === '未通过' || c.state === '无法判断' || c.state === '不稳定') return 'bad';
  if (c.state === '过期' || c.obligations.some(o => o.pendingRecheck || o.subclass === 'A2')) return 'warn';
  if (c.cleared || (c.state === '通过' && c.obligations.length > 0 && c.obligations.every(o => o.state === '通过'))) return 'done';
  return 'todo';
}

function neighborsOf(id) {
  const set = new Set([id]);
  for (const e of [...DATA.edges.solid, ...DATA.edges.dashed, ...DATA.edges.red]) {
    if (e.from === id) set.add(e.to);
    if (e.to === id) set.add(e.from);
  }
  return set;
}

function setFilter(m, btn) {
  filterMode = m;
  document.querySelectorAll('.toolbar button[data-filter]').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  render();
}

function toggleAll(collapse) {
  collapsed.clear();
  if (collapse) ['bad','warn','todo','done','retired'].forEach(g => collapsed.add(g));
  render();
}

function focusNode(id) {
  focusId = id;
  if (id) location.hash = 'focus=' + encodeURIComponent(id);
  else history.replaceState(null, '', location.pathname + location.search);
  document.getElementById('btn-unfocus').style.display = id ? '' : 'none';
  render();
}

function renderGraph(activeList) {
  const svg = document.getElementById('svg');
  const shown = focusId
    ? activeList.filter(c => neighborsOf(focusId).has(c.id))
    : activeList.slice(0, 18); // 超大型全览时图上只画前 18 个，避免变成毛线球
  const pos = new Map();
  const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(shown.length))));
  const W = Math.max(580, cols * 165);
  const H = Math.max(220, Math.ceil(shown.length / cols) * 76 + 40);
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

  shown.forEach((c, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    pos.set(c.id, { x: 85 + col * 160, y: 45 + row * 74, c });
  });

  const edgeSvg = [];
  const drawEdges = (arr, color, dash) => {
    for (const e of arr) {
      const a = pos.get(e.from), b = pos.get(e.to);
      if (!a || !b) continue;
      const hi = !focusId || e.from === focusId || e.to === focusId;
      edgeSvg.push('<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + color + '" stroke-width="' + (hi ? 2 : 1) + '" stroke-opacity="' + (hi ? .9 : .2) + '"' + (dash ? ' stroke-dasharray="5 4"' : '') + '/>');
    }
  };
  drawEdges(DATA.edges.solid, '#22c55e', false);
  drawEdges(DATA.edges.dashed, '#f59e0b', true);
  drawEdges(DATA.edges.red, '#ef4444', false);

  const nodeSvg = [];
  for (const [id, p] of pos.entries()) {
    const b = bucket(p.c);
    const fill = b === 'done' ? '#14532d' : (b === 'bad' ? '#7f1d1d' : (b === 'warn' ? '#78350f' : '#1e293b'));
    const stroke = id === focusId ? '#38bdf8' : (b === 'done' ? '#22c55e' : (b === 'bad' ? '#ef4444' : '#475569'));
    const lbl = (p.c.title || id).slice(0, 12);
    nodeSvg.push('<g style="cursor:pointer" onclick="focusNode(\\'' + id.replace(/'/g, "\\\\'") + '\\')"><rect x="' + (p.x - 66) + '" y="' + (p.y - 20) + '" width="132" height="40" rx="8" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (id === focusId ? 2.5 : 1.5) + '"/><text x="' + p.x + '" y="' + (p.y + 4) + '" fill="#f8fafc" font-size="11.5" text-anchor="middle">' + lbl.replace(/</g,'&lt;') + '</text></g>');
  }
  svg.innerHTML = edgeSvg.join('') + nodeSvg.join('');
  document.getElementById('graph-hint').textContent = focusId
    ? ('1-Hop 聚焦：' + focusId + '（共 ' + shown.length + ' 个相邻节点）')
    : (activeList.length > 18 ? '模块过多，全览仅绘前 18 个；点任意卡片进入 1-Hop 聚焦' : '点击节点即可聚焦上下游');
}

function renderDrawer() {
  const d = document.getElementById('drawer');
  const badge = document.getElementById('focus-badge');
  const c = DATA.contracts.find(x => x.id === focusId);
  if (!c) {
    badge.textContent = '';
    d.innerHTML = '<div class="muted">点击左侧任意模块查看详情。<br><br>本仓库共 <b>' + DATA.contracts.length + '</b> 个模块、<b>' + DATA.escapes.length + '</b> 条漏网门禁、<b>' + DATA.notes.length + '</b> 条 Agent 补充说明。</div>';
    return;
  }
  badge.textContent = '#focus=' + c.id;
  const obsHtml = c.obligations.length === 0
    ? '<div class="muted">尚无验收判据</div>'
    : c.obligations.map(o => {
        const cls = o.state === '通过' ? 'ok' : (o.state === '未通过' || o.state === '无法判断' ? 'bad' : (o.state === '过期' || o.pendingRecheck ? 'warn' : ''));
        return '<div class="ob-row ' + cls + '"><b>' + o.id + '</b> · ' + o.state + (o.subclassLabel ? ' (' + o.subclassLabel + ')' : '') + ' · 变异:' + o.teeth + '<div style="margin-top:3px">' + (o.claim || '').replace(/</g,'&lt;') + '</div>' + (o.reason ? '<div class="muted">原因：' + o.reason.replace(/</g,'&lt;') + '</div>' : '') + '</div>';
      }).join('');
  const notes = DATA.notes.slice(-5).map(n => '<div class="ob-row">' + (n.title || '').replace(/</g,'&lt;') + '</div>').join('');
  d.innerHTML = '<h3 style="margin:0 0 6px">' + (c.title || c.id).replace(/</g,'&lt;') + '</h3>' +
    '<div class="muted" style="margin-bottom:8px">ID: <code>' + c.id + '</code> · 状态：<b>' + (c.cleared ? '已通关' : c.state) + '</b> · ' + (c.frozen ? '🔒 已锁定' : '未锁定') + '</div>' +
    (c.why ? '<p style="margin:6px 0">' + c.why.replace(/</g,'&lt;') + '</p>' : '') +
    '<div style="margin:8px 0"><b>作用域：</b>' + (c.scope.length ? c.scope.map(s => '<code>' + s + '</code>').join(' ') : '<span class="muted">未划定</span>') + '</div>' +
    '<div style="margin:10px 0 6px"><b>验收判据（' + c.obligations.length + ' 条）</b></div>' + obsHtml +
    (notes ? '<div style="margin:12px 0 6px"><b>最近补充条目</b></div>' + notes : '');
}

function render() {
  document.getElementById('pct-pill').textContent = DATA.totalPct + '%';
  document.getElementById('proj-sub').textContent = DATA.projectSummary;
  const L = DATA.ledger;
  document.getElementById('top-stats').innerHTML =
    '<span class="chip">总计 ' + L.N + '</span>' +
    '<span class="chip ok">通过 ' + L.A + ' (算数 ' + L.A1 + ')</span>' +
    '<span class="chip bad">未过 ' + L.C + ' / 事故 ' + L.F + '</span>' +
    '<span class="chip warn">过期 ' + L.E + ' / 待重验 ' + L.A4 + '</span>';

  const q = (document.getElementById('q').value || '').trim().toLowerCase();
  const active = DATA.contracts.filter(c => !c.retired);
  const filtered = active.filter(c => {
    const b = bucket(c);
    if (filterMode === 'bad' && b !== 'bad') return false;
    if (filterMode === 'warn' && b !== 'warn') return false;
    if (filterMode === 'todo' && b !== 'todo') return false;
    if (filterMode === 'ok' && b !== 'done') return false;
    if (!q) return true;
    const hay = [c.id, c.title, c.why, ...c.scope, ...c.obligations.map(o => o.id + ' ' + o.claim)].join(' ').toLowerCase();
    return hay.includes(q);
  });

  document.getElementById('count-hint').textContent = '显示 ' + filtered.length + ' / ' + active.length + ' 个模块';
  const focusNeighbors = focusId ? neighborsOf(focusId) : null;
  const defs = [
    ['bad', '❌ 未通过 / 异常'],
    ['warn', '⚠️ 待重验 / 过期 / 无牙'],
    ['todo', '⏳ 进行中 / 待定'],
    ['done', '✅ 已全绿通过']
  ];
  const groupsHtml = [];
  for (const [key, label] of defs) {
    const list = filtered.filter(c => bucket(c) === key);
    if (list.length === 0) continue;
    const isCol = !q && filterMode === 'all' && !focusId && collapsed.has(key);
    const cards = list.map(c => {
      const dim = focusNeighbors && !focusNeighbors.has(c.id) ? ' dimmed' : '';
      const sel = c.id === focusId ? ' selected' : '';
      return '<div class="node-card' + dim + sel + '" onclick="focusNode(\\'' + c.id.replace(/'/g, "\\\\'") + '\\')">' +
        '<div class="node-title"><span>' + (c.title || c.id).replace(/</g,'&lt;') + '</span><span>' + (c.cleared ? '🏆' : (c.state === '通过' ? '✅' : c.state)) + '</span></div>' +
        '<div class="node-meta"><code>' + c.id + '</code> · ' + c.passTrusted + '/' + c.passTotal + ' 算数</div>' +
      '</div>';
    }).join('');
    groupsHtml.push('<div class="group' + (isCol ? ' collapsed' : '') + '">' +
      '<div class="group-hd" onclick="if(collapsed.has(\\'' + key + '\\'))collapsed.delete(\\'' + key + '\\');else collapsed.add(\\'' + key + '\\');render()">' +
      '<span>' + label + ' (' + list.length + ')</span><span class="muted">' + (isCol ? '▶ 点击展开' : '▼ 折叠') + '</span></div>' +
      '<div class="group-body">' + cards + '</div></div>');
  }
  document.getElementById('groups').innerHTML = groupsHtml.join('') || '<div style="padding:16px" class="muted">没有匹配的模块</div>';
  renderGraph(filtered);
  renderDrawer();
}

const hm = location.hash.match(/focus=([^&]+)/);
if (hm) focusId = decodeURIComponent(hm[1]);
document.getElementById('btn-unfocus').style.display = focusId ? '' : 'none';
render();
</script>
</body>
</html>`;
}

export function exportDashboardHtml(projectRoot, outPath = join(projectRoot, '.donegate', 'dashboard.html'), opts = {}) {
  try {
    const payload = buildDashboardPayload(projectRoot, opts);
    const html = renderDashboardHtml(payload);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, html, 'utf8');
    return { ok: true, outPath };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}
