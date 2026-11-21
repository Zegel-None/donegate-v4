// 谷歌风（Material 3 / Gemini）四视图画布渲染脚本生成器（<= 300 行聚焦子模块）
export function buildViewsScript() {
  return String.raw`
function renderMindmapTab(mods) {
  const buckets = [
    { key: 'ui', title: '网页界面', desc: '用户在浏览器里直接看到的页面', list: mods.filter(m => m.lane === 'ui') },
    { key: 'api', title: '后台服务接口', desc: '接收网页请求、处理业务数据的能力', list: mods.filter(m => m.lane === 'api') },
    { key: 'tool', title: '命令行与自动工具', desc: '可独立运行的脚本、命令或 AI 技能包', list: mods.filter(m => m.lane === 'tool') },
    { key: 'core', title: '内部支撑底座', desc: '被上层功能共同调用的核心逻辑与规则库', list: mods.filter(m => m.lane === 'core') }
  ].filter(b => b.list.length > 0);

  if (!buckets.length) {
    return '<div class="empty-box">没有找到匹配的功能模块，试试清空右上角搜索词或切换筛选条件。</div>';
  }

  let curY = 24;
  const svgNodes = [];
  const svgPaths = [];
  const rootX = 24, catX = 212, leafX = 426;
  const catCenters = [];

  buckets.forEach(b => {
    const isFolded = foldedGroups.has(b.key);
    const shownLeaves = isFolded ? [] : b.list.slice(0, 7);
    const blockH = Math.max(48, shownLeaves.length * 38);
    const catY = curY + blockH / 2;
    catCenters.push(catY);

    svgNodes.push('<g class="mm-node" onclick="toggleGroup(\'' + b.key + '\')">' +
      '<rect x="' + catX + '" y="' + (catY - 18) + '" width="166" height="36" rx="18" fill="var(--surface-tonal)" stroke="var(--border)"/>' +
      '<text x="' + (catX + 16) + '" y="' + (catY + 5) + '" fill="var(--text)" font-size="13">' + esc(b.title) + ' · ' + b.list.length + (isFolded ? '  +' : '  −') + '</text></g>');

    shownLeaves.forEach((m, idx) => {
      const ly = curY + idx * 38 + 19;
      svgPaths.push('<path d="M ' + (catX + 166) + ' ' + catY + ' C ' + (catX + 196) + ' ' + catY + ', ' + (leafX - 28) + ' ' + ly + ', ' + leafX + ' ' + ly + '" fill="none" stroke="var(--border)" stroke-width="1.5"/>');
      const dotColor = m.tone === 'ok' ? 'var(--green)' : (m.tone === 'warn' ? 'var(--amber)' : (m.tone === 'bad' ? 'var(--red)' : 'var(--muted)'));
      const isSel = selectedKind === 'mod' && selectedId === m.id;
      const lbl = (devMode ? m.path.split('/').slice(-2).join('/') : m.humanTitle).slice(0, 17);
      svgNodes.push('<g class="mm-node" onclick="pickMod(\'' + esc(m.id) + '\')">' +
        '<rect x="' + leafX + '" y="' + (ly - 15) + '" width="228" height="30" rx="15" fill="' + (isSel ? 'var(--primary-bg)' : 'var(--card)') + '" stroke="' + (isSel ? 'var(--primary)' : 'var(--border)') + '" stroke-width="' + (isSel ? 1.8 : 1) + '"' + (m.isWild ? ' stroke-dasharray="4 3"' : '') + '/>' +
        '<circle cx="' + (leafX + 14) + '" cy="' + ly + '" r="4.5" fill="' + dotColor + '"/>' +
        '<text x="' + (leafX + 26) + '" y="' + (ly + 4.5) + '" fill="var(--text)" font-size="12.5">' + esc(lbl) + '</text></g>');
    });
    if (!isFolded && b.list.length > 7) {
      svgNodes.push('<text x="' + (leafX + 12) + '" y="' + (curY + 7 * 38 + 15) + '" fill="var(--muted)" font-size="12">还有 ' + (b.list.length - 7) + ' 项，见下方卡片区</text>');
      curY += 24;
    }
    curY += blockH + 16;
  });

  const totalH = Math.max(156, curY + 8);
  const rootY = catCenters.length ? (catCenters[0] + catCenters[catCenters.length - 1]) / 2 : totalH / 2;
  catCenters.forEach(cy => {
    svgPaths.push('<path d="M ' + (rootX + 140) + ' ' + rootY + ' C ' + (rootX + 176) + ' ' + rootY + ', ' + (catX - 34) + ' ' + cy + ', ' + catX + ' ' + cy + '" fill="none" stroke="var(--primary)" stroke-opacity="0.45" stroke-width="1.6"/>');
  });
  svgNodes.push('<rect x="' + rootX + '" y="' + (rootY - 21) + '" width="140" height="42" rx="21" fill="var(--primary-bg)" stroke="var(--primary)" stroke-width="1.5"/>' +
    '<text x="' + (rootX + 70) + '" y="' + (rootY + 5) + '" fill="var(--primary-ink)" font-size="13.5" font-weight="600" text-anchor="middle">' + esc((ATLAS.project.name || '当前项目').slice(0, 12)) + '</text>');

  const cardsHtml = buckets.map(b => {
    const isFolded = foldedGroups.has(b.key);
    return '<div class="group-surface">' +
      '<div class="group-hd" onclick="toggleGroup(\'' + b.key + '\')">' +
      '<div><span class="group-title">' + esc(b.title) + '</span> <span class="muted">· ' + b.list.length + ' 项（' + esc(b.desc) + '）</span></div>' +
      '<span class="pill-ghost">' + (isFolded ? '展开' : '收起') + '</span></div>' +
      (isFolded ? '' : '<div class="card-grid">' + b.list.map(m => {
        const isSel = selectedKind === 'mod' && selectedId === m.id;
        const brTag = m.touchedByBranches && m.touchedByBranches.length ? '<div class="br-tag">支线施工中：' + esc(m.touchedByBranches.join('、')) + '</div>' : '';
        const sub = devMode
          ? '<div class="mono muted">' + esc(m.path) + (m.entrypoints[0]?.routePath ? ' · ' + esc(m.entrypoints[0].routePath) : '') + '</div>'
          : '<div class="muted">' + esc(m.kindLabel) + (m.isUnusedHint ? ' · 暂未被其他模块调用' : '') + '</div>';
        return '<div class="item-card ' + (isSel ? 'is-sel' : '') + (m.isWild ? ' is-wild' : '') + '" onclick="pickMod(\'' + esc(m.id) + '\')">' +
          '<div class="card-row"><b>' + esc(m.humanTitle) + '</b>' + toneBadge(m.tone, m.vibeLabel) + '</div>' + sub + brTag + '</div>';
      }).join('') + '</div>') + '</div>';
  }).join('');

  return '<div class="section-caption">轻点思维导图上的分组胶囊可展开或折叠；虚线卡片代表「AI 写了代码但还没设验收标准」的功能。</div>' +
    '<div class="canvas-stage"><svg viewBox="0 0 672 ' + totalH + '" style="min-height:' + Math.min(330, totalH) + 'px">' + svgPaths.join('') + svgNodes.join('') + '</svg></div>' +
    cardsHtml;
}

function renderArchTab(mods) {
  const lanes = [
    { key: 'ui', title: '网页界面', x: 20 },
    { key: 'api', title: '后台接口', x: 210 },
    { key: 'core', title: '核心能力与数据', x: 400 },
    { key: 'tool', title: '脚本与工具', x: 590 }
  ];
  const chain = computeReachableChain(spotlightId);
  const pos = new Map();
  const boxes = [];
  let maxH = 260;

  lanes.forEach(ln => {
    const laneMods = mods.filter(m => m.lane === ln.key);
    boxes.push('<text x="' + (ln.x + 84) + '" y="24" fill="var(--muted)" font-size="12.5" font-weight="600" text-anchor="middle">' + esc(ln.title) + ' (' + laneMods.length + ')</text>');
    const byDom = new Map();
    laneMods.forEach(m => { if (!byDom.has(m.domainKey)) byDom.set(m.domainKey, []); byDom.get(m.domainKey).push(m); });
    let y = 38;
    for (const [dKey, dMods] of byDom.entries()) {
      const domObj = ATLAS.domains.find(d => d.key === dKey);
      const domLabel = (devMode ? dKey : (domObj ? domObj.humanTitle : dKey)).slice(0, 11);
      const domCollapsed = collapsedDomains.has(ln.key + ':' + dKey) || (!spotlightId && dMods.length > 8);
      const visibleMods = domCollapsed ? dMods.filter(m => chain && chain.nodes.has(m.id)).slice(0, 4) : dMods.slice(0, 12);
      const boxH = 34 + Math.max(1, visibleMods.length) * 40 + (domCollapsed ? 14 : 6);
      boxes.push('<rect x="' + ln.x + '" y="' + y + '" width="168" height="' + boxH + '" rx="18" fill="var(--surface-tonal)" stroke="var(--border)"/>');
      boxes.push('<text style="cursor:pointer" onclick="toggleDomain(\'' + esc(ln.key + ':' + dKey) + '\')" x="' + (ln.x + 14) + '" y="' + (y + 21) + '" fill="var(--primary)" font-size="12" font-weight="600">' +
        esc(domLabel) + ' (' + dMods.length + ')' + (domCollapsed ? ' +' : ' −') + '</text>');
      let my = y + 32;
      if (visibleMods.length === 0) {
        dMods.forEach(m => pos.set(m.id, { x: ln.x + 84, y: y + boxH / 2 }));
        boxes.push('<text style="cursor:pointer" onclick="toggleDomain(\'' + esc(ln.key + ':' + dKey) + '\')" x="' + (ln.x + 84) + '" y="' + (my + 18) + '" fill="var(--muted)" font-size="12" text-anchor="middle">点击展开 ' + dMods.length + ' 项功能</text>');
      } else {
        visibleMods.forEach(m => {
          const cy = my + 16;
          pos.set(m.id, { x: ln.x + 84, y: cy });
          const dimmed = chain && !chain.nodes.has(m.id);
          const isSel = selectedKind === 'mod' && selectedId === m.id;
          const stroke = isSel ? 'var(--primary)' : (m.tone === 'ok' ? 'var(--green)' : (m.tone === 'bad' ? 'var(--red)' : 'var(--border)'));
          const title = (devMode ? m.path.split('/').pop() : m.humanTitle).slice(0, 11);
          boxes.push('<g style="cursor:pointer;opacity:' + (dimmed ? 0.2 : 1) + '" onclick="pickSpotlight(\'' + esc(m.id) + '\')">' +
            '<rect x="' + (ln.x + 9) + '" y="' + my + '" width="150" height="32" rx="16" fill="' + (isSel ? 'var(--primary-bg)' : 'var(--card)') + '" stroke="' + stroke + '" stroke-width="' + (isSel ? 1.8 : 1.1) + '"' + (m.isWild ? ' stroke-dasharray="4 3"' : '') + '/>' +
            '<text x="' + (ln.x + 84) + '" y="' + (my + 20) + '" fill="var(--text)" font-size="12" text-anchor="middle">' + esc(title) + '</text></g>');
          my += 40;
        });
        dMods.filter(m => !pos.has(m.id)).forEach(m => pos.set(m.id, { x: ln.x + 84, y: my - 20 }));
      }
      y += boxH + 12;
      if (y > maxH) maxH = y;
    }
  });

  const lines = [];
  ATLAS.edges.forEach((e, idx) => {
    const a = pos.get(e.from), b = pos.get(e.to);
    if (!a || !b || (a.x === b.x && a.y === b.y)) return;
    const onChain = !chain || chain.edges.has(idx);
    if (!spotlightId && idx > 85) return;
    const color = e.health === 'bridge' ? 'var(--primary)' : (e.health === 'red' || e.health === 'wild-call' ? 'var(--red)' : 'var(--green)');
    const dash = e.health === 'bridge' ? ' stroke-dasharray="5 4"' : (e.health === 'wild-call' ? ' stroke-dasharray="3 3"' : '');
    const dx = Math.abs(b.x - a.x) * 0.45 + 18;
    const x1 = a.x <= b.x ? a.x + 70 : a.x - 70;
    const x2 = a.x <= b.x ? b.x - 70 : b.x + 70;
    lines.push('<path d="M ' + x1 + ' ' + a.y + ' C ' + (x1 + (a.x <= b.x ? dx : -dx)) + ' ' + a.y + ', ' + (x2 + (a.x <= b.x ? -dx : dx)) + ' ' + b.y + ', ' + x2 + ' ' + b.y + '" fill="none" stroke="' + color + '" stroke-width="' + (onChain && spotlightId ? 2.1 : 1.2) + '" stroke-opacity="' + (onChain ? 0.85 : 0.08) + '"' + dash + '/>');
  });

  return '<div class="toolbar-inline">' +
    '<span class="muted">点选任意功能胶囊即可开启<b>「配合链路聚光灯」</b>（绿线=内部调用 · 蓝虚线=网页调后台接口 · 红线=跨界提醒）</span>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
    (spotlightId ? '<button class="chip-btn is-active" onclick="spotlightId=null;render()">退出聚光灯</button>' : '') +
    '<button class="chip-btn" onclick="zoomScale=Math.min(1.6,zoomScale+0.15);render()">放大 +</button>' +
    '<button class="chip-btn" onclick="zoomScale=Math.max(0.7,zoomScale-0.15);render()">缩小 −</button>' +
    '<button class="chip-btn" onclick="zoomScale=1;collapsedDomains.clear();render()">还原默认</button></div></div>' +
    '<div class="canvas-stage"><svg viewBox="0 0 780 ' + (maxH + 20) + '" style="width:' + Math.round(100 * zoomScale) + '%;min-height:300px">' + lines.join('') + boxes.join('') + '</svg></div>';
}

function renderBranchesTab() {
  if (!ATLAS.branches.length) return '<div class="empty-box">当前项目还没有创建 Git 版本记录，初始化后可在此自动追踪所有支线。</div>';
  const cards = ATLAS.branches.map(b => {
    const statusLabel = b.status === 'collision-warn' ? '注意：与另一支线改了同一处' : (b.status === 'dormant' ? ('半途搁置 · 已停工 ' + b.idleDays + ' 天') : (b.isDefault ? '主线稳定版' : '正在施工'));
    const tone = b.status === 'collision-warn' ? 'bad' : (b.status === 'dormant' ? 'warn' : (b.isDefault ? 'ok' : 'todo'));
    const wtNote = b.worktreePath && !b.isDefault ? ' · 在独立文件夹并行开发' : '';
    const domStr = b.humanDomains && b.humanDomains.length ? b.humanDomains.join('、') : (b.isDefault ? '承载全部已合入主线的功能' : '暂未产生与主线的代码差异');
    const colNote = b.collidesWith && b.collidesWith.length
      ? '<div class="collision-banner">撞车提醒：这条支线与 <b>' + b.collidesWith.map(c => esc(c.branch)).join('、') + '</b> 同时改了同一处功能，合并前建议点右侧复制指令让 AI 先核对！</div>' : '';
    const techRow = devMode
      ? '<div class="mono muted" style="margin-top:6px">branch: ' + esc(b.name) + ' · ahead +' + b.ahead + ' / behind -' + b.behind + (b.worktreePath ? ' · worktree: ' + esc(b.worktreePath) : '') + '</div>' : '';
    const isSel = selectedKind === 'branch' && selectedId === b.name;
    return '<div class="item-card ' + (isSel ? 'is-sel' : '') + '" style="margin-bottom:10px" onclick="pickBranch(\'' + esc(b.name) + '\')">' +
      '<div class="card-row"><div><b>' + esc(b.name) + '</b>' + (b.isCurrent ? ' <span class="badge b-todo">当前所在</span>' : '') + '<span class="muted">' + esc(wtNote) + '</span></div>' + toneBadge(tone, statusLabel) + '</div>' +
      '<div style="margin-top:6px">正在改的功能：<b>' + esc(domStr) + '</b>' + (b.lastSubject ? ' <span class="muted">（最近记录：' + esc(b.lastSubject.slice(0, 38)) + '）</span>' : '') + '</div>' +
      colNote + techRow + '</div>';
  }).join('');

  const specSec = (ATLAS.specs.settled.length || ATLAS.specs.activeChanges.length || ATLAS.specs.beadsOpen.length)
    ? '<div class="group-surface" style="margin-top:14px"><div class="group-hd"><span class="group-title">功能说明书与待办清单</span></div><div style="padding:12px 16px;font-size:13.5px">' +
      '<div>已建成功能档案：' + (ATLAS.specs.settled.length ? ATLAS.specs.settled.map(s => '<span class="badge b-ok">' + esc(s.title) + '</span>').join(' ') : '暂无') + '</div>' +
      '<div style="margin-top:8px">施工中变更单：' + (ATLAS.specs.activeChanges.length ? ATLAS.specs.activeChanges.map(s => '<span class="badge b-warn">' + esc(s.title) + '</span>').join(' ') : '暂无') + '</div>' +
      '<div style="margin-top:8px">待办任务项：' + (ATLAS.specs.beadsOpen.length ? ATLAS.specs.beadsOpen.map(s => '<span class="badge b-todo">' + esc(s.id + ' ' + s.title) + '</span>').join(' ') : '暂无') + '</div></div></div>'
    : '';

  return '<div class="section-caption">自动帮你记住每一条开发支线做到哪了——隔再久回来，也不会忘记还有哪些半成品没合回主线。</div>' + cards + specSec;
}

function renderLedgerTab(mods) {
  return '<div class="filter-bar">' +
    [['all', '全部 (' + ATLAS.modules.length + ')'], ['attention', '需关注：待重测或报错'], ['wild', '还没加保护 (' + ATLAS.project.wildCount + ')'], ['ok', '已验真放心用']].map(([k, lbl]) =>
      '<button class="chip-btn ' + (healthFilter === k ? 'is-active' : '') + '" onclick="healthFilter=\'' + k + '\';render()">' + lbl + '</button>'
    ).join('') + '</div>' +
    '<div style="overflow-x:auto"><table class="g-table"><thead><tr><th>功能名称</th><th>类别</th><th>保护状态</th><th>关联支线</th>' + (devMode ? '<th>代码路径与契约</th>' : '') + '</tr></thead><tbody>' +
    mods.map(m => '<tr class="' + (selectedKind === 'mod' && selectedId === m.id ? 'sel-row' : '') + '" onclick="pickMod(\'' + esc(m.id) + '\')">' +
      '<td><b>' + esc(m.humanTitle) + '</b></td>' +
      '<td>' + esc(m.kindLabel) + '</td>' +
      '<td>' + toneBadge(m.tone, m.vibeLabel) + '</td>' +
      '<td>' + esc((m.touchedByBranches || []).join('、') || '—') + '</td>' +
      (devMode ? '<td class="mono muted">' + esc(m.path) + (m.contractId ? ' [' + esc(m.contractId) + ']' : '') + '</td>' : '') + '</tr>'
    ).join('') + '</tbody></table></div>';
}
`;
}
