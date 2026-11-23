// Visual Studio / Visio 风格卡片缩放与移动智能标尺（连接点拉直、六向边缘/中心对齐与水平/垂直等间距几何解算）

export function solveVisioPortAxisSnap(rawPos, portPairs, axis, portTol = 8) {
  if (!Array.isArray(portPairs) || portPairs.length === 0) return null;
  const isY = axis === 'y';
  let best = null;
  for (const pair of portPairs) {
    const off = isY ? Number(pair.portOffsetY) : Number(pair.portOffsetX);
    const peer = isY ? Number(pair.peerPortY) : Number(pair.peerPortX);
    if (!Number.isFinite(off) || !Number.isFinite(peer)) continue;
    const targetPos = peer - off;
    const absDelta = Math.abs(targetPos - rawPos);
    if (absDelta > portTol) continue;
    const rankScore = absDelta + (pair.muted ? 0.08 : 0);
    if (!best || rankScore < best.rankScore) best = { targetPos, absDelta, rankScore };
  }
  if (!best) return null;
  const snappedPos = best.targetPos;
  const matches = [];
  for (const pair of portPairs) {
    const off = isY ? Number(pair.portOffsetY) : Number(pair.portOffsetX);
    const peer = isY ? Number(pair.peerPortY) : Number(pair.peerPortX);
    if (Number.isFinite(off) && Number.isFinite(peer) && Math.abs((snappedPos + off) - peer) <= 0.5) {
      matches.push({
        axis, linePos: peer,
        portOffsetX: Number(pair.portOffsetX) || 0, portOffsetY: Number(pair.portOffsetY) || 0,
        peerPortX: Number(pair.peerPortX) || 0, peerPortY: Number(pair.peerPortY) || 0,
        peerNodeId: pair.peerNodeId || ''
      });
    }
  }
  return { targetPos: snappedPos, absDelta: best.absDelta, matches };
}

export function solveVisioCardEdgeSnap(rawPos, size, siblings, axis, tol = 7) {
  if (!Array.isArray(siblings) || siblings.length === 0) return null;
  const isX = axis === 'x';
  const dragAnchors = isX
    ? [{ key: 'left', off: 0, center: false }, { key: 'centerX', off: size / 2, center: true }, { key: 'right', off: size, center: false }]
    : [{ key: 'top', off: 0, center: false }, { key: 'centerY', off: size / 2, center: true }, { key: 'bottom', off: size, center: false }];
  let best = null;
  for (const sib of siblings) {
    const base = isX ? sib.x : sib.y;
    const len = isX ? sib.w : sib.h;
    for (const da of dragAnchors) {
      for (const sa of [base, base + len / 2, base + len]) {
        const targetPos = sa - da.off;
        const absDelta = Math.abs(targetPos - rawPos);
        if (absDelta > tol) continue;
        const rankScore = absDelta + (da.center ? 0.04 : 0);
        if (!best || rankScore < best.rankScore) best = { targetPos, absDelta, rankScore, anchor: da.key, linePos: sa };
      }
    }
  }
  return best ? { targetPos: best.targetPos, absDelta: best.absDelta, anchor: best.anchor, linePos: best.linePos } : null;
}

function collectVisioMatchedAlignGuides(finalX, finalY, w, h, siblings) {
  if (!Array.isArray(siblings) || siblings.length === 0) return [];
  const guidesMap = new Map();
  const mergeGuide = (axis, pos, start, end, anchor, isCenter) => {
    const k = `${axis}:${Math.round(pos * 2) / 2}`;
    const prev = guidesMap.get(k);
    if (!prev) {
      guidesMap.set(k, { axis, pos, start, end, anchor, isCenter });
    } else {
      prev.start = Math.min(prev.start, start);
      prev.end = Math.max(prev.end, end);
      if (!isCenter) { prev.isCenter = false; prev.anchor = anchor; }
    }
  };
  const xAs = [['left', finalX, false], ['centerX', finalX + w / 2, true], ['right', finalX + w, false]];
  const yAs = [['top', finalY, false], ['centerY', finalY + h / 2, true], ['bottom', finalY + h, false]];
  for (const sib of siblings) {
    for (const [key, val, isC] of xAs) {
      for (const sx of [sib.x, sib.x + sib.w / 2, sib.x + sib.w]) {
        if (Math.abs(val - sx) <= 0.5) mergeGuide('x', sx, Math.min(finalY, sib.y) - 14, Math.max(finalY + h, sib.y + sib.h) + 14, key, isC);
      }
    }
    for (const [key, val, isC] of yAs) {
      for (const sy of [sib.y, sib.y + sib.h / 2, sib.y + sib.h]) {
        if (Math.abs(val - sy) <= 0.5) mergeGuide('y', sy, Math.min(finalX, sib.x) - 14, Math.max(finalX + w, sib.x + sib.w) + 14, key, isC);
      }
    }
  }
  return [...guidesMap.values()];
}

export function solveVisioEqualSpacingSnap(rawX, rawY, w, h, siblings, axis, tol = 8) {
  if (!Array.isArray(siblings) || siblings.length < 2) return null;
  const isY = axis === 'y';
  const rawP = isY ? rawY : rawX, pSize = isY ? h : w;
  const rawC = isY ? rawX : rawY, cSize = isY ? w : h;
  const items = [];
  for (const sib of siblings) {
    const sc = isY ? sib.x : sib.y, scSize = isY ? sib.w : sib.h;
    const overlap = Math.min(rawC + cSize, sc + scSize) - Math.max(rawC, sc);
    const centerDist = Math.abs((rawC + cSize / 2) - (sc + scSize / 2));
    if (overlap <= 0 && centerDist > Math.max(cSize, scSize) * 1.15) continue;
    const sp = isY ? sib.y : sib.x, spSize = isY ? sib.h : sib.w;
    items.push({ id: sib.id, p: sp, pe: sp + spSize, c: sc, ce: sc + scSize });
  }
  if (items.length < 2) return null;

  const prev1 = items.filter((it) => it.pe <= rawP + tol).sort((a, b) => b.pe - a.pe)[0] || null;
  const next1 = items.filter((it) => it.p >= rawP + pSize - tol).sort((a, b) => a.p - b.p)[0] || null;
  const cands = [];
  if (prev1 && next1 && (next1.p - prev1.pe) >= pSize) {
    const blocked = items.some((m) => m.id !== prev1.id && m.id !== next1.id && m.p >= prev1.pe - 0.5 && m.pe <= next1.p + 0.5);
    if (!blocked) {
      const gap = (next1.p - prev1.pe - pSize) / 2, targetP = prev1.pe + gap, absDelta = Math.abs(rawP - targetP);
      if (absDelta <= tol) cands.push({ targetP, gap, absDelta, mode: 'between' });
    }
  }
  if (prev1) {
    const prev2 = items.filter((it) => it.id !== prev1.id && it.pe <= prev1.p + 0.5).sort((a, b) => b.pe - a.pe)[0] || null;
    if (prev2 && prev1.p - prev2.pe >= -0.5) {
      const refGap = Math.max(0, prev1.p - prev2.pe), targetP = prev1.pe + refGap, absDelta = Math.abs(rawP - targetP);
      if (absDelta <= tol) cands.push({ targetP, gap: refGap, absDelta, mode: 'after' });
    }
  }
  if (next1) {
    const next2 = items.filter((it) => it.id !== next1.id && it.p >= next1.pe - 0.5).sort((a, b) => a.p - b.p)[0] || null;
    if (next2 && next2.p - next1.pe >= -0.5) {
      const refGap = Math.max(0, next2.p - next1.pe), targetP = next1.p - refGap - pSize, absDelta = Math.abs(rawP - targetP);
      if (absDelta <= tol) cands.push({ targetP, gap: refGap, absDelta, mode: 'before' });
    }
  }
  if (cands.length === 0) return null;

  cands.sort((a, b) => (a.absDelta - b.absDelta) || (a.mode === 'between' ? -1 : 1));
  const best = cands[0];
  const dragNode = { id: '__drag__', p: best.targetP, pe: best.targetP + pSize, c: rawC, ce: rawC + cSize };
  const rawPairs = [];
  let curB = dragNode;
  const seenB = new Set([dragNode.id]);
  while (curB) {
    const prv = items.filter((it) => !seenB.has(it.id) && Math.abs((curB.p - it.pe) - best.gap) <= 1)
      .sort((a, b) => Math.abs((curB.p - a.pe) - best.gap) - Math.abs((curB.p - b.pe) - best.gap))[0];
    if (!prv) break;
    seenB.add(prv.id); rawPairs.push({ from: prv, to: curB }); curB = prv;
  }
  let curF = dragNode;
  const seenF = new Set([dragNode.id]);
  while (curF) {
    const nxt = items.filter((it) => !seenF.has(it.id) && Math.abs((it.p - curF.pe) - best.gap) <= 1)
      .sort((a, b) => Math.abs((a.p - curF.pe) - best.gap) - Math.abs((b.p - curF.pe) - best.gap))[0];
    if (!nxt) break;
    seenF.add(nxt.id); rawPairs.push({ from: curF, to: nxt }); curF = nxt;
  }
  rawPairs.sort((a, b) => a.from.pe - b.from.pe);
  const segments = rawPairs.map(({ from, to }) => {
    const ovS = Math.max(from.c, to.c), ovE = Math.min(from.ce, to.ce);
    const crossMid = ovE > ovS ? (ovS + ovE) / 2 : ((from.c + from.ce) / 2 + (to.c + to.ce) / 2) / 2;
    return { axis, p1: from.pe, p2: to.p, crossPos: Math.round(crossMid), gap: Math.round((to.p - from.pe) * 10) / 10, fromId: from.id, toId: to.id };
  });
  return { targetPos: best.targetP, gap: best.gap, absDelta: best.absDelta, mode: best.mode, segments };
}

function pickWinningAxisSnap(portCand, spaceCand, alignCand) {
  const pool = [];
  if (portCand) pool.push({ kind: 'port', score: portCand.absDelta - 2, targetPos: portCand.targetPos });
  if (spaceCand) pool.push({ kind: 'spacing', score: spaceCand.absDelta - 0.5, targetPos: spaceCand.targetPos });
  if (alignCand) pool.push({ kind: 'align', score: alignCand.absDelta, targetPos: alignCand.targetPos });
  if (pool.length === 0) return null;
  const order = { port: 0, spacing: 1, align: 2 };
  pool.sort((a, b) => (a.score - b.score) || (order[a.kind] - order[b.kind]));
  return pool[0];
}

export function solveVisioMoveSnap(params = {}) {
  const rawX = Number(params.rawX) || 0, rawY = Number(params.rawY) || 0;
  const w = Number(params.w) || 252, h = Number(params.h) || 140;
  if (params.altKey) {
    return { x: rawX, y: rawY, dx: 0, dy: 0, snappedX: false, snappedY: false, winnerX: null, winnerY: null, portSnaps: [], alignGuides: [], equalGapsX: [], equalGapsY: [] };
  }
  const siblings = Array.isArray(params.siblings) ? params.siblings : [];
  const portPairs = Array.isArray(params.portPairs) ? params.portPairs : [];
  const alignTol = params.alignTol ?? 7, spaceTol = params.spaceTol ?? 8, portTol = params.portTol ?? 8;

  const winX = pickWinningAxisSnap(
    solveVisioPortAxisSnap(rawX, portPairs, 'x', portTol),
    solveVisioEqualSpacingSnap(rawX, rawY, w, h, siblings, 'x', spaceTol),
    solveVisioCardEdgeSnap(rawX, w, siblings, 'x', alignTol)
  );
  const finalX = winX ? winX.targetPos : rawX;

  const winY = pickWinningAxisSnap(
    solveVisioPortAxisSnap(rawY, portPairs, 'y', portTol),
    solveVisioEqualSpacingSnap(finalX, rawY, w, h, siblings, 'y', spaceTol),
    solveVisioCardEdgeSnap(rawY, h, siblings, 'y', alignTol)
  );
  const finalY = winY ? winY.targetPos : rawY;

  const finalSpaceX = solveVisioEqualSpacingSnap(finalX, finalY, w, h, siblings, 'x', 0.5);
  const finalSpaceY = solveVisioEqualSpacingSnap(finalX, finalY, w, h, siblings, 'y', 0.5);
  const finalPortX = solveVisioPortAxisSnap(finalX, portPairs, 'x', 0.5);
  const finalPortY = solveVisioPortAxisSnap(finalY, portPairs, 'y', 0.5);

  const portSnaps = [];
  if (finalPortX) {
    for (const m of finalPortX.matches) {
      portSnaps.push({ axis: 'x', linePos: m.linePos, dragPortX: m.linePos, dragPortY: finalY + m.portOffsetY, peerPortX: m.peerPortX, peerPortY: m.peerPortY, peerNodeId: m.peerNodeId });
    }
  }
  if (finalPortY) {
    for (const m of finalPortY.matches) {
      portSnaps.push({ axis: 'y', linePos: m.linePos, dragPortX: finalX + m.portOffsetX, dragPortY: m.linePos, peerPortX: m.peerPortX, peerPortY: m.peerPortY, peerNodeId: m.peerNodeId });
    }
  }
  return {
    x: finalX, y: finalY, dx: finalX - rawX, dy: finalY - rawY,
    snappedX: Boolean(winX), snappedY: Boolean(winY),
    winnerX: winX ? winX.kind : null, winnerY: winY ? winY.kind : null,
    portSnaps,
    alignGuides: collectVisioMatchedAlignGuides(finalX, finalY, w, h, siblings),
    equalGapsX: (finalSpaceX && finalSpaceX.segments.length >= 2) ? finalSpaceX.segments : [],
    equalGapsY: (finalSpaceY && finalSpaceY.segments.length >= 2) ? finalSpaceY.segments : []
  };
}

const WB_SNAP_SOLVER_FNS = [
  solveVisioPortAxisSnap, solveVisioCardEdgeSnap, collectVisioMatchedAlignGuides,
  solveVisioEqualSpacingSnap, pickWinningAxisSnap, solveVisioMoveSnap
];

const WB_LEGACY_SNAP_SCRIPT = [
  "    // 13. 桌面级级联右键菜单",
  "    // ============================================================================",
  "    ",
  "    // ============================================================================",
  "    // 13b. Visual Studio 风格缩放/移动智能标尺（等宽/等高标尺磁吸 + 边缘对齐参考线）",
  "    // ============================================================================",
  "    function clearSnaplines() {",
  "      const svg = document.getElementById('snaplines-svg');",
  "      if (svg) svg.innerHTML = '';",
  "    }",
  "",
  "    function computeResizeWithVsSnap(resizingId, rawW, rawH, minW = 164, minH = 72) {",
  "      const nodes = getActiveNodesList();",
  "      const selfNode = nodes.find((n) => n.id === resizingId);",
  "      if (!selfNode) return { w: Math.max(minW, rawW), h: Math.max(minH, rawH) };",
  "",
  "      const siblings = [];",
  "      nodes.forEach((n) => {",
  "        if (n.id === resizingId) return;",
  "        const el = document.getElementById(`card-${n.id}`);",
  "        if (!el) return;",
  "        siblings.push({",
  "          id: n.id,",
  "          title: n.title,",
  "          x: el.offsetLeft,",
  "          y: el.offsetTop,",
  "          w: el.offsetWidth,",
  "          h: el.offsetHeight,",
  "          right: el.offsetLeft + el.offsetWidth,",
  "          bottom: el.offsetTop + el.offsetHeight",
  "        });",
  "      });",
  "",
  "      const SNAP_TOL = 8;",
  "      let finalW = rawW;",
  "      let finalH = rawH;",
  "      let matchedWidthCards = [];",
  "      let matchedHeightCards = [];",
  "      let alignRightCard = null;",
  "      let alignBottomCard = null;",
  "",
  "      // 1) Check Equal-Width matches (Visual Studio size snap, respecting minW!)",
  "      let bestWDiff = SNAP_TOL + 1;",
  "      siblings.forEach((sib) => {",
  "        if (sib.w < minW) return;",
  "        const diff = Math.abs(rawW - sib.w);",
  "        if (diff <= SNAP_TOL && diff < bestWDiff) {",
  "          bestWDiff = diff;",
  "          finalW = sib.w;",
  "        }",
  "      });",
  "      if (bestWDiff <= SNAP_TOL) {",
  "        matchedWidthCards = siblings.filter((sib) => Math.abs(sib.w - finalW) <= 1);",
  "      } else {",
  "        siblings.forEach((sib) => {",
  "          const candW = sib.right - selfNode.x;",
  "          if (candW < minW) return;",
  "          const edgeDiff = Math.abs((selfNode.x + rawW) - sib.right);",
  "          if (edgeDiff <= SNAP_TOL) {",
  "            finalW = candW;",
  "            alignRightCard = sib;",
  "          }",
  "        });",
  "      }",
  "",
  "      // 2) Check Equal-Height matches (Visual Studio size snap, respecting minH!)",
  "      let bestHDiff = SNAP_TOL + 1;",
  "      siblings.forEach((sib) => {",
  "        if (sib.h < minH) return;",
  "        const diff = Math.abs(rawH - sib.h);",
  "        if (diff <= SNAP_TOL && diff < bestHDiff) {",
  "          bestHDiff = diff;",
  "          finalH = sib.h;",
  "        }",
  "      });",
  "      if (bestHDiff <= SNAP_TOL) {",
  "        matchedHeightCards = siblings.filter((sib) => Math.abs(sib.h - finalH) <= 1);",
  "      } else {",
  "        siblings.forEach((sib) => {",
  "          const candH = sib.bottom - selfNode.y;",
  "          if (candH < minH) return;",
  "          const edgeDiff = Math.abs((selfNode.y + rawH) - sib.bottom);",
  "          if (edgeDiff <= SNAP_TOL) {",
  "            finalH = candH;",
  "            alignBottomCard = sib;",
  "          }",
  "        });",
  "      }",
  "      finalW = Math.max(minW, finalW);",
  "      finalH = Math.max(minH, finalH);",
  "",
  "      // Render Visual Studio Snaplines & Dimension Rulers onto #snaplines-svg",
  "      const svg = document.getElementById('snaplines-svg');",
  "      const parts = [];",
  "      const sx = selfNode.x;",
  "      const sy = selfNode.y;",
  "",
  "      if (alignRightCard) {",
  "        const rx = sx + finalW;",
  "        const y1 = Math.min(sy, alignRightCard.y) - 14;",
  "        const y2 = Math.max(sy + finalH, alignRightCard.bottom) + 14;",
  "        parts.push(`<line class=\"vs-align-line\" x1=\"${rx}\" y1=\"${y1}\" x2=\"${rx}\" y2=\"${y2}\"></line>`);",
  "      }",
  "      if (alignBottomCard) {",
  "        const by = sy + finalH;",
  "        const x1 = Math.min(sx, alignBottomCard.x) - 14;",
  "        const x2 = Math.max(sx + finalW, alignBottomCard.right) + 14;",
  "        parts.push(`<line class=\"vs-align-line\" x1=\"${x1}\" y1=\"${by}\" x2=\"${x2}\" y2=\"${by}\"></line>`);",
  "      }",
  "",
  "      // Equal-Width Horizontal Ruler (`|--- W: 252px (与 N 张卡片等宽) ---|`)",
  "      if (matchedWidthCards.length > 0) {",
  "        const ry = sy - 16;",
  "        parts.push(`",
  "          <line class=\"vs-size-ruler\" x1=\"${sx}\" y1=\"${ry}\" x2=\"${sx + finalW}\" y2=\"${ry}\"></line>",
  "          <line class=\"vs-size-ruler\" x1=\"${sx}\" y1=\"${ry - 5}\" x2=\"${sx}\" y2=\"${ry + 5}\"></line>",
  "          <line class=\"vs-size-ruler\" x1=\"${sx + finalW}\" y1=\"${ry - 5}\" x2=\"${sx + finalW}\" y2=\"${ry + 5}\"></line>",
  "        `);",
  "        const labelTxt = `W: ${finalW}px · 与 ${matchedWidthCards.length} 张卡片等宽`;",
  "        const pillW = labelTxt.length * 6.8 + 16;",
  "        const midX = sx + finalW / 2;",
  "        parts.push(`",
  "          <rect x=\"${midX - pillW / 2}\" y=\"${ry - 10}\" width=\"${pillW}\" height=\"19\" rx=\"5\" fill=\"#e11d48\"></rect>",
  "          <text class=\"vs-ruler-label\" x=\"${midX}\" y=\"${ry + 3}\" text-anchor=\"middle\">${esc(labelTxt)}</text>",
  "        `);",
  "        // Highlight reference width rulers on the matched sibling cards!",
  "        matchedWidthCards.forEach((mc) => {",
  "          const mry = mc.y - 10;",
  "          parts.push(`",
  "            <line class=\"vs-size-match-ref\" x1=\"${mc.x}\" y1=\"${mry}\" x2=\"${mc.x + mc.w}\" y2=\"${mry}\"></line>",
  "            <line class=\"vs-size-match-ref\" x1=\"${mc.x}\" y1=\"${mry - 4}\" x2=\"${mc.x}\" y2=\"${mry + 4}\"></line>",
  "            <line class=\"vs-size-match-ref\" x1=\"${mc.x + mc.w}\" y1=\"${mry - 4}\" x2=\"${mc.x + mc.w}\" y2=\"${mry + 4}\"></line>",
  "          `);",
  "        });",
  "      }",
  "",
  "      // Equal-Height Vertical Ruler (`I--- H: 188px (与 N 张卡片等高) ---I`)",
  "      if (matchedHeightCards.length > 0) {",
  "        const rx = sx + finalW + 16;",
  "        const midY = sy + finalH / 2;",
  "        parts.push(`",
  "          <line class=\"vs-size-ruler\" x1=\"${rx}\" y1=\"${sy}\" x2=\"${rx}\" y2=\"${sy + finalH}\"></line>",
  "          <line class=\"vs-size-ruler\" x1=\"${rx - 5}\" y1=\"${sy}\" x2=\"${rx + 5}\" y2=\"${sy}\"></line>",
  "          <line class=\"vs-size-ruler\" x1=\"${rx - 5}\" y1=\"${sy + finalH}\" x2=\"${rx + 5}\" y2=\"${sy + finalH}\"></line>",
  "        `);",
  "        const labelTxt = `H: ${finalH}px · 与 ${matchedHeightCards.length} 张等高`;",
  "        const pillW = labelTxt.length * 6.8 + 16;",
  "        parts.push(`",
  "          <rect x=\"${rx + 8}\" y=\"${midY - 10}\" width=\"${pillW}\" height=\"19\" rx=\"5\" fill=\"#e11d48\"></rect>",
  "          <text class=\"vs-ruler-label\" x=\"${rx + 8 + pillW / 2}\" y=\"${midY + 3}\" text-anchor=\"middle\">${esc(labelTxt)}</text>",
  "        `);",
  "        // Highlight reference height rulers on every matched sibling card!",
  "        matchedHeightCards.forEach((mc) => {",
  "          const mrx = mc.right + 9;",
  "          parts.push(`",
  "            <line class=\"vs-size-match-ref\" x1=\"${mrx}\" y1=\"${mc.y}\" x2=\"${mrx}\" y2=\"${mc.bottom}\"></line>",
  "            <line class=\"vs-size-match-ref\" x1=\"${mrx - 4}\" y1=\"${mc.y}\" x2=\"${mrx + 4}\" y2=\"${mc.y}\"></line>",
  "            <line class=\"vs-size-match-ref\" x1=\"${mrx - 4}\" y1=\"${mc.bottom}\" x2=\"${mrx + 4}\" y2=\"${mc.bottom}\"></line>",
  "          `);",
  "        });",
  "      }",
  "",
  "      if (svg) svg.innerHTML = parts.join('');",
  "      return { w: finalW, h: finalH };",
  "    }",
  "",
  "    function computeMoveWithVsSnap(movingIdsSet, leadId, rawX, rawY) {",
  "      const nodes = getActiveNodesList();",
  "      const leadEl = document.getElementById(`card-${leadId}`);",
  "      if (!leadEl) return { x: rawX, y: rawY };",
  "      const siblings = [];",
  "      nodes.forEach((n) => {",
  "        if (movingIdsSet.has(n.id)) return;",
  "        const el = document.getElementById(`card-${n.id}`);",
  "        if (el) siblings.push({ id: n.id, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });",
  "      });",
  "      return solveVisioMoveSnap({ rawX, rawY, w: leadEl.offsetWidth, h: leadEl.offsetHeight, siblings });",
  "    }"
].join('\n');

export function buildWbSnapRulers() {
  const fnsText = WB_SNAP_SOLVER_FNS.map((fn) => fn.toString().replace(/^export\s+/, '')).join('\n\n');
  return `${WB_LEGACY_SNAP_SCRIPT}\n${fnsText}`;
}
