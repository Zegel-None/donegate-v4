#!/usr/bin/env node
// 上游通用驾驶舱单向对齐状态检查器（对比平级 ../ZoomCockpit 单一事实源与本仓内置可插拔驾驶舱内核，gate-tooling）
// 用法：node tools/sync-zoom-cockpit.mjs [--upstream <dir>] [--json]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../skill/hash.mjs';

const DG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_UPSTREAM = resolve(DG_ROOT, '..', '..', 'ZoomCockpit');

const MODULE_PAIRS = [
  ['runner/core/cbm-export-truth.mjs', 'src/core/cbm-export-truth.mjs'],
  ['runner/core/cbm-rank.mjs', 'src/core/cbm-rank.mjs'],
  ['runner/core/js-mask-lexer.mjs', 'src/core/js-mask-lexer.mjs'],
  ['runner/core/view-budget.mjs', 'src/core/view-budget.mjs'],
  ['runner/cockpit/adapter-protocol.mjs', 'src/cockpit/adapter-protocol.mjs'],
  ['runner/cockpit/cockpit-budget.mjs', 'src/cockpit/cockpit-budget.mjs'],
  ['runner/cockpit/cockpit-render.mjs', 'src/cockpit/cockpit-render.mjs'],
  ['runner/cockpit/cockpit-mcp.mjs', 'src/cockpit/cockpit-mcp.mjs']
];

function inspectUpstreamStatus(upstreamDir = DEFAULT_UPSTREAM) {
  const absUp = resolve(upstreamDir);
  if (!existsSync(absUp)) {
    return { found: false, upstream: absUp, version: null, pairs: [] };
  }
  const verPath = join(absUp, 'VERSION');
  const version = existsSync(verPath) ? readFileSync(verPath, 'utf8').trim() : 'unknown';
  const pairs = MODULE_PAIRS.map(([localRel, upRel]) => {
    const lAbs = join(DG_ROOT, localRel);
    const uAbs = join(absUp, upRel);
    const lExists = existsSync(lAbs);
    const uExists = existsSync(uAbs);
    const lHash = lExists ? sha256(readFileSync(lAbs, 'utf8')).slice(0, 12) : null;
    const uHash = uExists ? sha256(readFileSync(uAbs, 'utf8')).slice(0, 12) : null;
    return {
      local: localRel,
      upstream: upRel,
      status: !uExists ? 'missing-upstream' : (!lExists ? 'missing-local' : (lHash === uHash ? 'identical' : 'adapted')),
      localHash: lHash,
      upstreamHash: uHash
    };
  });
  return { found: true, upstream: absUp, version, pairs };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const upIdx = process.argv.indexOf('--upstream');
  const upstream = upIdx >= 0 && process.argv[upIdx + 1] ? process.argv[upIdx + 1] : DEFAULT_UPSTREAM;
  const rep = inspectUpstreamStatus(upstream);
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(rep, null, 2)}\n`);
    process.exit(rep.found ? 0 : 1);
  }
  if (!rep.found) {
    process.stderr.write(`未检测到平级上游仓库：${rep.upstream}\n`);
    process.exit(1);
  }
  process.stdout.write(`ZoomCockpit 上游对齐面板（upstream=${rep.upstream} · v${rep.version}）\n`);
  for (const p of rep.pairs) {
    process.stdout.write(`  [${p.status.padEnd(10)}] ${p.local}  <->  ${p.upstream} (${p.localHash} / ${p.upstreamHash})\n`);
  }
}
