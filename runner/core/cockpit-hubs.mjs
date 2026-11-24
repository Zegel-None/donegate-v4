// 零魔法数字符号依赖图与 Satopää Kneedle 曲率拐点承重接口提取器（<= 350 行）
import { existsSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { readMaybe } from '../../skill/io.mjs';
import { maskCommentsAndStrings } from './ast-stub.mjs';

// Satopää et al. (2011) Kneedle 无参最大曲率拐点（均匀分布时返回 0，绝不硬凑假中心）
export function kneedleElbowCount(sortedDescWeights) {
  const pos = (sortedDescWeights || []).filter((w) => w > 0);
  const n = pos.length;
  if (n <= 1) return n;
  const sum = pos.reduce((a, b) => a + b, 0);
  let cum = 0;
  let maxDiff = 0;
  let knee = 0;
  for (let i = 0; i < n; i++) {
    cum += pos[i];
    const diff = (cum / sum) - ((i + 1) / n);
    if (diff > maxDiff + 1e-9) {
      maxDiff = diff;
      knee = i + 1;
    }
  }
  return knee;
}

function chFindBalParens(text, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i;
  }
  return -1;
}

function chExtractFnSignature(raw, symbol) {
  const fnM = raw.match(new RegExp(`(?:export\\s+)?(?:async\\s+)?function\\s+${symbol}\\s*\\(`));
  if (!fnM) return null;
  const openP = fnM.index + fnM[0].length - 1;
  const closeP = chFindBalParens(raw, openP);
  if (closeP <= openP) return null;
  const params = raw.slice(openP + 1, closeP)
    .split(',')
    .map((p) => p.trim().replace(/\s*=[\s\S]*$/, '').trim())
    .filter(Boolean)
    .join(', ');
  return `${symbol}(${params})`;
}

export function resolveExportSymbolSignature(root, relFile, symbol, depth = 0) {
  if (depth > 2) return symbol;
  const raw = readMaybe(join(root, relFile));
  if (!raw) return symbol;
  const direct = chExtractFnSignature(raw, symbol);
  if (direct) return direct;
  const reM = raw.match(new RegExp(`export\\s*\\{[\\s\\S]*?\\b${symbol}\\b[\\s\\S]*?\\}\\s*from\\s*['"]([^'"]+)['"]`));
  if (!reM || !reM[1].startsWith('.')) return symbol;
  const base = normalize(join(dirname(relFile), reM[1])).replace(/\\/g, '/');
  const hit = [base, `${base}.mjs`, `${base}/index.mjs`].find((cand) => existsSync(join(root, cand)));
  return hit ? resolveExportSymbolSignature(root, hit, symbol, depth + 1) : symbol;
}

function chRegisterContractExports(root, node, symbolDefs, symByName) {
  const seen = new Map();
  for (const ex of node.stub?.exportedSymbols || []) {
    if (!ex.symbol || ex.symbol.startsWith('reexport:')) continue;
    const prev = seen.get(ex.symbol);
    if (prev) {
      if (!prev.files.includes(ex.file)) prev.files.push(ex.file);
      continue;
    }
    const entry = {
      files: [ex.file],
      primaryFile: ex.file,
      symbol: ex.symbol,
      signature: resolveExportSymbolSignature(root, ex.file, ex.symbol),
      ownerId: node.id,
      crossContracts: [],
      extFiles: 0
    };
    symbolDefs.push(entry);
    seen.set(ex.symbol, entry);
    if (!symByName.has(ex.symbol)) symByName.set(ex.symbol, []);
    symByName.get(ex.symbol).push(entry);
  }
}

function chRecordSymbolCaller(dst, cf, srcOwners) {
  if (dst.files.includes(cf)) return;
  dst.extFiles += 1;
  for (const so of srcOwners) {
    if (so && so !== dst.ownerId && !dst.crossContracts.includes(so)) dst.crossContracts.push(so);
  }
}

function chScanFileReferences(root, cf, symByName, srcOwners) {
  const raw = readMaybe(join(root, cf));
  if (!raw) return;
  const masked = maskCommentsAndStrings(raw, extname(cf).toLowerCase());
  const hits = new Set();
  for (const m of masked.matchAll(/\b[A-Za-z_$][A-Za-z0-9_$]*\b/g)) {
    if (symByName.has(m[0])) hits.add(m[0]);
  }
  for (const symName of hits) {
    for (const dst of symByName.get(symName) || []) chRecordSymbolCaller(dst, cf, srcOwners);
  }
}

export function computeContractKneedleHubs(root, graphNodes, allFiles, fileOwners) {
  const symbolDefs = [];
  const symByName = new Map();
  for (const n of graphNodes) chRegisterContractExports(root, n, symbolDefs, symByName);
  for (const cf of allFiles) {
    if (/\.(?:mjs|cjs|js|ts)$/.test(cf)) chScanFileReferences(root, cf, symByName, fileOwners.get(cf) || []);
  }
  const hubsByContract = {};
  for (const n of graphNodes) {
    const mine = symbolDefs.filter((s) => s.ownerId === n.id);
    const crossList = mine
      .filter((s) => s.crossContracts.length > 0)
      .sort((a, b) => (b.crossContracts.length * b.extFiles) - (a.crossContracts.length * a.extFiles) || b.extFiles - a.extFiles);
    const crossKnee = kneedleElbowCount(crossList.map((s) => s.crossContracts.length * s.extFiles));
    const selectedCross = crossList.slice(0, crossKnee);
    const intraList = mine.filter((s) => s.crossContracts.length === 0 && s.extFiles > 0).sort((a, b) => b.extFiles - a.extFiles);
    const intraKnee = selectedCross.length <= 1 ? kneedleElbowCount(intraList.map((s) => s.extFiles)) : 0;
    hubsByContract[n.id] = {
      totalExported: mine.length,
      crossTotal: crossList.length,
      uniformCross: crossList.length > 1 && crossKnee === 0,
      selectedCross,
      selectedIntra: intraList.slice(0, intraKnee)
    };
  }
  return { uniqueSymbolCount: symbolDefs.length, hubsByContract };
}
