// 谷歌风工作台外壳逻辑：明亮/黑暗主题切换、一键刷新后台数据、右侧穿透抽屉与 AI 指令复制（<= 300 行聚焦子模块）
export function buildShellScript() {
  return String.raw`
let activeTab = 'mindmap';
let devMode = false;
let healthFilter = 'all';
let selectedKind = 'mod';
let selectedId = (ATLAS.modules[0] && ATLAS.modules[0].id) || null;
let spotlightId = null;
let zoomScale = 1;
let liveConnected = false;
const foldedGroups = new Set();
const collapsedDomains = new Set();

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function toneBadge(tone, text) {
  const cls = tone === 'ok' ? 'b-ok' : (tone === 'warn' ? 'b-warn' : (tone === 'bad' ? 'b-bad' : (tone === 'wild' ? 'b-wild' : 'b-todo')));
  return '<span class="badge ' + cls + '">' + esc(text) + '</span>';
}

function showSnack(msg) {
  const el = document.getElementById('snack');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__snackTimer);
  window.__snackTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function copyTextSafe(txt, btnEl) {
  const done = () => {
    showSnack('已复制到剪贴板！直接粘贴给你的 AI 即可');
    if (btnEl) {
      const orig = btnEl.textContent;
      btnEl.textContent = '已复制 ✓';
      setTimeout(() => { btnEl.textContent = orig; }, 1400);
    }
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(txt).then(done).catch(() => fallbackCopy(txt, done));
  } else fallbackCopy(txt, done);
}

function fallbackCopy(txt, cb) {
  const ta = document.createElement('textarea');
  ta.value = txt;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  try { document.execCommand('copy'); } catch { /* 非致命降级，不影响主状态 */ }
  document.body.removeChild(ta);
  cb();
}

function getLiveBaseUrl() {
  if (location.protocol === 'http:' || location.protocol === 'https:') return location.origin;
  const port = ATLAS.project && ATLAS.project.livePort;
  return port ? ('http://127.0.0.1:' + port) : null;
}

async function probeLiveServer() {
  const base = getLiveBaseUrl();
  if (!base) return false;
  try {
    const r = await fetch(base + '/api/ping', { method: 'GET' });
    if (!r.ok) return false;
    const j = await r.json();
    liveConnected = Boolean(j && j.ok);
  } catch (e) { liveConnected = false; }
  updateSyncPill();
  return liveConnected;
}

function updateSyncPill(timeText) {
  const el = document.getElementById('sync-pill');
  if (!el) return;
  const hhmm = timeText || new Date(ATLAS.generatedAt || Date.now()).toTimeString().slice(0, 8);
  if (liveConnected) {
    el.className = 'sync-pill is-live';
    el.textContent = '● 实时同步已连接 · ' + hhmm;
  } else {
    el.className = 'sync-pill';
    el.textContent = '本地快照 · ' + hhmm;
  }
}

async function refreshBackendData() {
  const btn = document.getElementById('btn-refresh');
  const icon = document.getElementById('refresh-icon');
  if (icon) icon.classList.add('spin');
  if (btn) btn.disabled = true;

  const base = getLiveBaseUrl();
  try {
    if (!base) throw new Error('no-port');
    const r = await fetch(base + '/api/atlas/refresh', { method: 'POST' });
    const data = await r.json();
    if (!r.ok || !data || !data.ok || !data.atlas) throw new Error(data?.reason || 'refresh-failed');
    window.ATLAS = data.atlas;
    ATLAS = data.atlas;
    liveConnected = true;
    if (!ATLAS.modules.some(m => m.id === selectedId) && selectedKind === 'mod') {
      selectedId = (ATLAS.modules[0] && ATLAS.modules[0].id) || null;
    }
    renderHeaderKpis();
    render();
    updateSyncPill(new Date().toTimeString().slice(0, 8));
    document.getElementById('offline-guide').style.display = 'none';
    showSnack('✓ 已重新扫描项目后台，所有功能与支线已更新到最新状态');
  } catch (e) {
    liveConnected = false;
    updateSyncPill();
    document.getElementById('offline-guide').style.display = 'flex';
    showSnack('当前处于静态文件模式，请按顶部提示一键开启后台实时同步');
  } finally {
    if (icon) setTimeout(() => icon.classList.remove('spin'), 350);
    if (btn) btn.disabled = false;
  }
}

function applySavedTheme() {
  let saved = null;
  try { saved = localStorage.getItem('dg-atlas-theme'); } catch { /* 非致命降级，不影响主状态 */ }
  const dark = saved ? (saved === 'dark') : false; // 默认采用明亮大气的谷歌浅色主题
  document.body.classList.toggle('dark-mode', dark);
  updateThemeBtn(dark);
}

function toggleTheme() {
  const dark = !document.body.classList.contains('dark-mode');
  document.body.classList.toggle('dark-mode', dark);
  try { localStorage.setItem('dg-atlas-theme', dark ? 'dark' : 'light'); } catch { /* 非致命降级，不影响主状态 */ }
  updateThemeBtn(dark);
}

function updateThemeBtn(dark) {
  const b = document.getElementById('btn-theme');
  if (b) b.textContent = dark ? '☀ 切换明亮模式' : '☾ 切换黑暗模式';
}

function dismissGuide() {
  document.getElementById('onboard-bar').style.display = 'none';
  try { localStorage.setItem('dg-atlas-guide-hide', '1'); } catch { /* 非致命降级，不影响主状态 */ }
}

function renderHeaderKpis() {
  const p = ATLAS.project || {};
  const colCnt = (ATLAS.branches || []).filter(b => b.status === 'collision-warn').length;
  const domCnt = (ATLAS.branches || []).filter(b => b.status === 'dormant').length;
  document.getElementById('pct-badge').textContent = '验收进度 ' + Number(p.totalPct || 0) + '%';
  document.getElementById('proj-summary').textContent = p.summary || '';
  document.getElementById('kpi-root').innerHTML =
    '<div class="kpi-tile"><div class="muted">已做出的功能与模块</div><div class="kpi-num">' + (p.moduleCount || 0) + ' 项</div><div class="muted">对外页面 / 接口 / 工具 ' + (p.entrypointCount || 0) + ' 个</div></div>' +
    '<div class="kpi-tile"><div class="muted">验收保护覆盖</div><div class="kpi-num">' + (p.governedCount || 0) + ' / ' + (p.moduleCount || 0) + '</div><div class="muted">' + (p.wildCount > 0 ? ('有 ' + p.wildCount + ' 项还没加保护') : '全部功能均已纳入保护') + '</div></div>' +
    '<div class="kpi-tile"><div class="muted">开发支线追踪</div><div class="kpi-num">' + (ATLAS.branches || []).length + ' 条</div><div class="muted">' + ((colCnt + domCnt) > 0 ? ('撞车提醒 ' + colCnt + ' · 停工支线 ' + domCnt) : '各支线互不冲突') + '</div></div>' +
    '<div class="kpi-tile"><div class="muted">可靠验真项（防假绿）</div><div class="kpi-num">' + ((ATLAS.ledger && ATLAS.ledger.A1) || 0) + ' / ' + ((ATLAS.ledger && ATLAS.ledger.N) || 0) + '</div><div class="muted">待重测 ' + (((ATLAS.ledger && ATLAS.ledger.E) || 0) + ((ATLAS.ledger && ATLAS.ledger.A4) || 0)) + ' · 未过 ' + ((ATLAS.ledger && ATLAS.ledger.C) || 0) + '</div></div>';
}

function getFilteredModules() {
  const q = (document.getElementById('q').value || '').trim().toLowerCase();
  return ATLAS.modules.filter(m => {
    if (healthFilter === 'attention' && m.tone !== 'bad' && m.tone !== 'warn') return false;
    if (healthFilter === 'wild' && !m.isWild) return false;
    if (healthFilter === 'ok' && m.tone !== 'ok') return false;
    if (!q) return true;
    const hay = [m.humanTitle, m.path, m.kindLabel, m.vibeLabel, m.contractId || '', ...(m.touchedByBranches || []), ...(m.entrypoints || []).map(e => (e.routePath || '') + ' ' + e.humanTitle)].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function computeReachableChain(startModId) {
  if (!startModId) return null;
  const keep = new Set([startModId]);
  const keepEdges = new Set();
  const fwd = [startModId];
  while (fwd.length) {
    const cur = fwd.shift();
    ATLAS.edges.forEach((e, idx) => {
      if (e.from === cur) { keepEdges.add(idx); if (!keep.has(e.to)) { keep.add(e.to); fwd.push(e.to); } }
    });
  }
  const bwd = [startModId];
  const seenBwd = new Set([startModId]);
  while (bwd.length) {
    const cur = bwd.shift();
    ATLAS.edges.forEach((e, idx) => {
      if (e.to === cur) { keepEdges.add(idx); keep.add(e.from); if (!seenBwd.has(e.from)) { seenBwd.add(e.from); bwd.push(e.from); } }
    });
  }
  return { nodes: keep, edges: keepEdges };
}

function renderDrawer() {
  const box = document.getElementById('drawer');
  if (selectedKind === 'branch') {
    const b = ATLAS.branches.find(x => x.name === selectedId);
    if (!b) return;
    box.innerHTML = '<div class="muted">' + (b.isDefault ? '项目主线' : '开发支线') + '</div>' +
      '<h3 class="drawer-title">' + esc(b.name) + '</h3>' +
      '<div class="explain-card">' + (b.isDefault ? '这是项目稳定主干线，所有已验收完成的功能最终都会合入这里。' : ('距主线领先 ' + b.ahead + ' 次保存、落后 ' + b.behind + ' 次保存，最近一次改动在 ' + b.idleDays + ' 天前。')) + '</div>' +
      '<div class="ai-action-card"><div class="ai-caption">直接发给 AI 处理这条支线：</div><div class="prompt-box">' + esc(b.aiPrompt) + '</div>' +
      '<button type="button" class="primary-pill-btn" id="btn-ai-copy">复制这句话发给 AI 处理</button></div>' +
      '<details ' + (devMode ? 'open' : '') + ' class="tech-fold"><summary>展开开发者技术细节（改动文件与 Git 参数）</summary>' +
      '<div class="mono-list">基线分支：' + esc(b.baseBranch) + '<br>工作目录：' + esc(b.worktreePath || '当前主目录') + '<br>最近提交：' + esc(b.lastCommitAt || '—') +
      '<br>改动文件 (' + b.changedFiles.length + ')：<br>' + (b.changedFiles.slice(0, 15).map(esc).join('<br>') || '无') + '</div></details>';
    document.getElementById('btn-ai-copy').onclick = function() { copyTextSafe(b.aiPrompt, this); };
    return;
  }

  const m = ATLAS.modules.find(x => x.id === selectedId) || ATLAS.modules[0];
  if (!m) { box.innerHTML = '<div class="muted">尚未扫描到代码模块。</div>'; return; }
  const callers = ATLAS.edges.filter(e => e.to === m.id);
  const callees = ATLAS.edges.filter(e => e.from === m.id);
  const contractObj = m.contractId ? ATLAS.contracts.find(c => c.id === m.contractId) : null;
  const cliCmd = m.isWild
    ? ('node runner/donegate.mjs contract new ' + m.domainKey.replace(/[^a-z0-9-]/gi, '-').toLowerCase() + ' --scope ' + m.path)
    : ('node runner/donegate.mjs check ' + m.contractId);

  box.innerHTML = '<div class="card-row"><div><div class="muted">' + esc(m.kindLabel) + '</div><h3 class="drawer-title">' + esc(m.humanTitle) + '</h3></div>' + toneBadge(m.tone, m.vibeLabel) + '</div>' +
    '<div class="explain-card">' + esc(m.vibeExplain) + '</div>' +
    '<div class="ai-action-card"><div class="ai-caption">不用敲代码，点一下复制现成指令发给你的 AI：</div><div class="prompt-box">' + esc(m.aiPrompt) + '</div>' +
    '<button type="button" class="primary-pill-btn" id="btn-ai-copy">复制这句话发给 AI 处理</button></div>' +
    '<div class="rel-card"><b>前后配合关系</b>' +
    '<div style="margin-top:6px"><span class="muted">谁用到了它：</span>' + (callers.length ? callers.slice(0, 6).map(e => '<a href="javascript:void(0)" onclick="pickMod(\'' + esc(e.from) + '\')">' + esc(e.fromTitle) + '</a>').join('、') : '顶层入口或独立工具') + '</div>' +
    '<div style="margin-top:6px"><span class="muted">它用到了谁：</span>' + (callees.length ? callees.slice(0, 6).map(e => '<a href="javascript:void(0)" onclick="pickMod(\'' + esc(e.to) + '\')">' + esc(e.toTitle) + (e.kind === 'http-bridge' ? '（前后端接口连接）' : '') + '</a>').join('、') : '底层基础能力（不依赖别处）') + '</div>' +
    '<div style="margin-top:6px"><span class="muted">正在改它的支线：</span>' + esc((m.touchedByBranches || []).join('、') || '目前只在主线稳定运行') + '</div></div>' +
    '<details ' + (devMode ? 'open' : '') + ' class="tech-fold"><summary>展开开发者技术细节（文件路径 / 接口签名 / 契约与终端命令）</summary>' +
    '<div class="mono-list">' +
    '<div><b>文件路径：</b>' + esc(m.path) + '（' + esc(m.lang) + ' · ' + m.lines + ' 行）</div>' +
    (m.entrypoints.length ? '<div><b>入口签名：</b>' + m.entrypoints.map(e => esc(e.techLabel)).join('；') + '</div>' : '') +
    (m.exports.length ? '<div><b>导出接口：</b>' + esc(m.exports.join(', ')) + '</div>' : '') +
    '<div><b>内部判定：</b>' + esc(m.techSummary) + (m.contractId ? '（契约: ' + esc(m.contractId) + '）' : '') + '</div>' +
    (contractObj && contractObj.obligations ? '<div style="margin-top:4px"><b>判据状态：</b><br>' + contractObj.obligations.map(o => '· ' + esc(o.id) + ' [' + esc(o.state) + (o.subclass ? '/' + esc(o.subclass) : '') + ']').join('<br>') + '</div>' : '') +
    '<div style="margin-top:6px"><b>终端命令：</b><br><code>' + esc(cliCmd) + '</code></div></div></details>';
  document.getElementById('btn-ai-copy').onclick = function() { copyTextSafe(m.aiPrompt, this); };
}

function toggleGroup(k) { if (foldedGroups.has(k)) foldedGroups.delete(k); else foldedGroups.add(k); render(); }
function toggleDomain(k) { if (collapsedDomains.has(k)) collapsedDomains.delete(k); else collapsedDomains.add(k); render(); }
function pickMod(id) { selectedKind = 'mod'; selectedId = id; render(); }
function pickSpotlight(id) { selectedKind = 'mod'; selectedId = id; spotlightId = (spotlightId === id ? null : id); render(); }
function pickBranch(name) { selectedKind = 'branch'; selectedId = name; render(); }
function switchTab(t) { activeTab = t; render(); }
function toggleDevMode() {
  devMode = !devMode;
  const b = document.getElementById('btn-dev');
  b.classList.toggle('is-active', devMode);
  b.textContent = devMode ? '开发者细节：已开启' : '开发者细节';
  render();
}

function render() {
  document.querySelectorAll('.seg-tab').forEach(b => b.classList.toggle('is-active', b.dataset.tab === activeTab));
  const mods = getFilteredModules();
  const stage = document.getElementById('stage');
  if (activeTab === 'mindmap') stage.innerHTML = renderMindmapTab(mods);
  else if (activeTab === 'arch') stage.innerHTML = renderArchTab(mods);
  else if (activeTab === 'branches') stage.innerHTML = renderBranchesTab();
  else stage.innerHTML = renderLedgerTab(mods);
  renderDrawer();
}

try { if (localStorage.getItem('dg-atlas-guide-hide') === '1') document.getElementById('onboard-bar').style.display = 'none'; } catch { /* 非致命降级，不影响主状态 */ }
const hm = location.hash.match(/focus=([^&]+)/);
if (hm) {
  const cid = decodeURIComponent(hm[1]);
  const hit = ATLAS.modules.find(m => m.contractId === cid || m.id === cid);
  if (hit) selectedId = hit.id;
}
applySavedTheme();
renderHeaderKpis();
updateSyncPill();
render();
probeLiveServer();
`;
}
