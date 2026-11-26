// 工具能力清单门禁：bricks/<tool>/capabilities.json 必须与注册表、契约、wiring-baseline 三方一致。
//
// 为什么需要它：能力清单是「这个工具能观测什么、我们接了哪些、为什么」的唯一记录。没有门禁时它会立刻腐烂——
// 加砖忘写清单、清单说接了什么但注册表没接、advisory 的理由被清空，都会悄悄发生（与 2026-11-20 早先
// registry ↔ ledger 漂移同一形状）。
//
// 用法：
//   node skill/check-brick-capabilities.mjs [--root <项目根>] [--red-self-test]
// 退出码（§八 四值）：0 三方一致 / 1 有不一致 / 2 清单结构损坏 / 3 读不出（含本仓没有 bricks/ 或 contracts/）
//
// 诚实边界：
//   1. 只校验「清单 ↔ 注册表 ↔ 契约 ↔ 基线」的一致性与字段完整性，**不判断清单里少列了哪些观测**
//      （少列是认识问题，机器判不了；只能靠加砖时人对照上游输出补）。
//   2. 不校验 assertableAs 的取值是否真是该观测能接受的断言方式——那是语义，交门 5 复核。
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonStrict } from './io.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const KINDS = new Set(['count', 'list', 'map', 'digest', 'boolean', 'artifact', 'state', 'rule-pack', 'endpoint']);
const PORT_TYPES = new Set(['SPEC', 'ARTIFACT', 'TEXT', 'PROMPT', 'SIGNAL', 'FLOW', 'ANY']);
const ASSERTABLE = new Set(['zero', 'max', 'min', 'empty', 'non-empty', 'subset-exists', 'compare', 'manual']);

const arg = (k, d = null) => {
  const i = process.argv.indexOf(k);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d;
};

function readContractsIndex(root) {
  const cDir = join(root, 'contracts');
  if (!existsSync(cDir)) return null;
  const map = new Map();
  for (const e of readdirSync(cDir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const r = readJsonStrict(join(cDir, e.name, 'contract.json'));
    if (!r.ok || !r.value) continue;
    map.set(e.name, new Set((Array.isArray(r.value.obligations) ? r.value.obligations : []).map((o) => o && o.id).filter(Boolean)));
  }
  return map;
}

function capAuditCardPorts(tool, card, fails) {
  if (!card || typeof card !== 'object') {
    fails.push(`${tool}: card 必须是对象`);
    return;
  }
  for (const side of ['inputs', 'outputs']) {
    if (card[side] === undefined) continue;
    if (!Array.isArray(card[side])) {
      fails.push(`${tool}: card.${side} 必须是数组`);
      continue;
    }
    for (const p of card[side]) {
      if (!p || !p.id || !p.name || !PORT_TYPES.has(p.type)) {
        fails.push(`${tool}: card.${side} 端口需含合法 id/name/type`);
      }
    }
  }
}

function capAuditHeader(a, doc, fails) {
  if (doc.tool !== a.tool) fails.push(`${a.tool}: 清单 tool=${doc.tool} 与目录/注册表不一致`);
  if (doc.registryId !== a.id) fails.push(`${a.tool}: 清单 registryId=${doc.registryId} 与注册表 ${a.id} 不一致`);
  if (!Array.isArray(doc.observables) || doc.observables.length === 0) {
    fails.push(`${a.tool}: observables 必须是非空数组`);
    return false;
  }
  if (!Array.isArray(doc.blindSpots)) fails.push(`${a.tool}: blindSpots 必须是数组`);
  if (!Array.isArray(doc.requiresProject)) fails.push(`${a.tool}: requiresProject 必须是数组`);
  if (doc.archetype !== undefined && (typeof doc.archetype !== 'string' || !doc.archetype.trim())) {
    fails.push(`${a.tool}: archetype 必须是非空字符串`);
  }
  if (doc.card !== undefined) capAuditCardPorts(a.tool, doc.card, fails);
  return true;
}

function capAuditObservableAssertable(at, assertableAs, fails) {
  if (!Array.isArray(assertableAs) || assertableAs.length === 0) {
    fails.push(`${at} assertableAs 必须非空`);
    return;
  }
  for (const x of assertableAs) {
    if (!ASSERTABLE.has(x)) fails.push(`${at} assertableAs 含未知取值：${x}`);
  }
}

function capAuditObservable(tool, disposition, o, idx, fails) {
  const at = `${tool}.observables[${idx}]`;
  if (!o || typeof o !== 'object') {
    fails.push(`${at} 不是对象`);
    return;
  }
  if (typeof o.id !== 'string' || !o.id.trim()) fails.push(`${at} 缺 id`);
  if (typeof o.from !== 'string' || !o.from.trim()) fails.push(`${at} 缺 from（观测来源字段）`);
  if (!KINDS.has(o.kind)) fails.push(`${at} kind 非法：${o.kind}`);
  capAuditObservableAssertable(at, o.assertableAs, fails);
  if (typeof o.wired !== 'boolean') fails.push(`${at} 缺 wired 布尔`);
  if (o.wired === false && (typeof o.reason !== 'string' || !o.reason.trim())) {
    fails.push(`${at} 标了 wired=false 却没写 reason（不接的理由不许留空）`);
  }
  if (o.wired === true && disposition && disposition.state !== 'wired') {
    fails.push(`${at} 标了 wired=true，但整个工具的 disposition 是 ${disposition.state}（自相矛盾）`);
  }
}

function capAuditWiredObligationRef(tool, ref, regRefs, contracts, fails) {
  if (typeof ref !== 'string' || !ref.trim()) {
    fails.push(`${tool}: obligation 含非法条目 ${JSON.stringify(ref)}`);
    return;
  }
  if (!regRefs.includes(ref)) fails.push(`${tool}: 清单 obligation ${ref} 与注册表 checkedBy 不一致`);
  if (!contracts) {
    fails.push(`${tool}: 本仓没有 contracts/，无法确认 obligation 真实存在`);
    return;
  }
  const [cid, oid] = ref.split('/');
  const obs = contracts.get(cid);
  if (!obs) fails.push(`${tool}: obligation ${ref} 指向的契约不存在：${cid}`);
  else if (!obs.has(oid)) fails.push(`${tool}: 契约 ${cid} 里没有判据 ${oid}`);
}

function capAuditWiredDisposition(a, d, anyWiredObs, contracts, fails) {
  if (!anyWiredObs) fails.push(`${a.tool}: disposition=wired 但没有任何 wired 观测`);
  // 一个工具可能替多条判据作证（如 codegraph 同时管环与影响面），所以 obligation 允许字符串或数组
  const obRefs = Array.isArray(d.obligation) ? d.obligation : (typeof d.obligation === 'string' ? [d.obligation] : []);
  if (obRefs.length === 0) fails.push(`${a.tool}: disposition=wired 缺 obligation`);
  const regRefs = Array.isArray(a.checkedBy) ? a.checkedBy : [a.checkedBy];
  for (const ref of obRefs) capAuditWiredObligationRef(a.tool, ref, regRefs, contracts, fails);
  for (const ref of regRefs) {
    if (!obRefs.includes(ref)) fails.push(`${a.tool}: 注册表 checkedBy 里的 ${ref} 没写进能力清单`);
  }
}

function capAuditSingleAdapter(a, bricksDir, contracts, advisoryIds, fails) {
  if (!a || !a.tool) {
    fails.push('注册表存在缺 tool 的条目');
    return null;
  }
  const p = join(bricksDir, a.tool, 'capabilities.json');
  if (!existsSync(p)) {
    fails.push(`缺能力清单：bricks/${a.tool}/capabilities.json`);
    return null;
  }
  const r = readJsonStrict(p);
  if (!r.ok || !r.value) {
    fails.push(`bricks/${a.tool}/capabilities.json 读不出或损坏`);
    return null;
  }
  const doc = r.value;
  if (!capAuditHeader(a, doc, fails)) return null;
  for (const [i, o] of doc.observables.entries()) capAuditObservable(a.tool, doc.disposition, o, i, fails);

  const anyWiredObs = doc.observables.some((o) => o && o.wired === true);
  const d = doc.disposition || {};
  if (d.state === 'wired') {
    capAuditWiredDisposition(a, d, anyWiredObs, contracts, fails);
    return 'wired';
  }
  if (d.state === 'advisory') {
    if (anyWiredObs) fails.push(`${a.tool}: disposition=advisory 但有 wired 观测（自相矛盾）`);
    if (typeof d.reason !== 'string' || !d.reason.trim()) fails.push(`${a.tool}: disposition=advisory 缺 reason`);
    if (!advisoryIds.has(a.id)) fails.push(`${a.tool}: disposition=advisory 但不在 wiring-baseline.advisory 里（两处必须同源）`);
    return 'advisory';
  }
  fails.push(`${a.tool}: disposition.state 必须是 wired 或 advisory，实际 ${JSON.stringify(d.state)}`);
  return null;
}

export function auditCapabilities(root) {
  const fails = [];
  const regRes = readJsonStrict(join(root, 'adapters.registry.json'));
  if (!regRes.ok) return { fails: ['adapters.registry.json 读不出或损坏'], ok: false, exitCode: regRes.error === 'parse' ? 2 : 3 };
  const adapters = regRes.value && regRes.value.adapters;
  if (!Array.isArray(adapters)) return { fails: ['adapters.registry.json 缺少 adapters 数组'], ok: false, exitCode: 2 };

  const contracts = readContractsIndex(root);
  const baseRes = readJsonStrict(join(root, 'skill', 'wiring-baseline.json'));
  const advisoryIds = new Set(baseRes.ok && baseRes.value && Array.isArray(baseRes.value.advisory)
    ? baseRes.value.advisory.map((a) => a && a.id).filter(Boolean) : []);

  const bricksDir = join(root, 'bricks');
  if (!existsSync(bricksDir)) return { fails: ['本仓没有 bricks/（能力清单还没建立）'], ok: false, exitCode: 3, adapters: adapters.length };

  const dirs = readdirSync(bricksDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  for (const tool of dirs) {
    if (!adapters.some((a) => a && a.tool === tool)) fails.push(`bricks/${tool}/ 在注册表里没有对应适配器（孤儿清单）`);
  }

  let wiredBricks = 0;
  let advisoryBricks = 0;
  for (const a of adapters) {
    const kind = capAuditSingleAdapter(a, bricksDir, contracts, advisoryIds, fails);
    if (kind === 'wired') wiredBricks++;
    else if (kind === 'advisory') advisoryBricks++;
  }

  const exitCode = fails.length ? 1 : 0;
  return { fails, ok: fails.length === 0, exitCode, adapters: adapters.length, wiredBricks, advisoryBricks };
}

// ── 必红样本：好样本必须绿，破坏一处必须红 ──
function runRedSelfTest() {
  const tmp = mkdtempSync(join(tmpdir(), 'cap-red-'));
  let bad = 0;
  const t = (name, cond, extra = '') => {
    if (cond) console.log('  ✓ ' + name);
    else {
      bad++;
      console.log('  ✗ ' + name + (extra ? ' → ' + extra : ''));
    }
  };
  const build = (mutate = () => {}) => {
    const d = join(tmp, 'case-' + Math.random().toString(36).slice(2, 8));
    mkdirSync(join(d, 'contracts', 'c1'), { recursive: true });
    mkdirSync(join(d, 'skill'), { recursive: true });
    mkdirSync(join(d, 'bricks', 'oktool'), { recursive: true });
    mkdirSync(join(d, 'bricks', 'advtool'), { recursive: true });
    writeFileSync(join(d, 'adapters.registry.json'), JSON.stringify({
      protocolVersion: '1.1',
      adapters: [
        { id: 'oktool@stage4', tool: 'oktool', stage: 4, role: 'soft', checkedBy: 'c1/o1', protocolVersion: '1.1', testedToolRange: '>=1.0.0 <2.0.0', blindSpots: ['x'] },
        { id: 'advtool@stage4', tool: 'advtool', stage: 4, role: 'soft', checkedBy: 'c01/x', protocolVersion: '1.1', testedToolRange: '>=1.0.0 <2.0.0', blindSpots: ['y'] }
      ]
    }, null, 2));
    writeFileSync(join(d, 'contracts', 'c1', 'contract.json'), JSON.stringify({ id: 'c1', obligations: [{ id: 'o1' }] }));
    writeFileSync(join(d, 'skill', 'wiring-baseline.json'), JSON.stringify({ pending: [], advisory: [{ id: 'advtool@stage4', reason: '不构成判据' }] }));
    const okDoc = {
      tool: 'oktool', registryId: 'oktool@stage4',
      observables: [{ id: 'x', from: 'x', kind: 'count', assertableAs: ['zero'], wired: true, note: 'n' }],
      requiresProject: [], blindSpots: ['x'],
      disposition: { state: 'wired', obligation: 'c1/o1' }
    };
    const advDoc = {
      tool: 'advtool', registryId: 'advtool@stage4',
      observables: [{ id: 'y', from: 'y', kind: 'count', assertableAs: ['max'], wired: false, reason: '建议类', note: 'n' }],
      requiresProject: [], blindSpots: ['y'],
      disposition: { state: 'advisory', reason: '不构成判据' }
    };
    mutate({ okDoc, advDoc, d });
    writeFileSync(join(d, 'bricks', 'oktool', 'capabilities.json'), JSON.stringify(okDoc.okDoc || okDoc, null, 2));
    writeFileSync(join(d, 'bricks', 'advtool', 'capabilities.json'), JSON.stringify(advDoc.advDoc || advDoc, null, 2));
    return d;
  };
  try {
    t('好样本：三方一致 → 0', auditCapabilities(build()).exitCode === 0, JSON.stringify(auditCapabilities(build()).fails));

    const noFile = build((m) => { m.okDoc = { ...m.okDoc, _skip: true }; });
    rmSync(join(noFile, 'bricks', 'oktool', 'capabilities.json'), { force: true });
    t('缺清单 → 必红', auditCapabilities(noFile).fails.some((f) => f.includes('缺能力清单')));

    const badObl = build((m) => { m.okDoc.disposition.obligation = 'c1/nope'; });
    t('obligation 指向不存在的判据 → 必红', auditCapabilities(badObl).fails.some((f) => f.includes('没有判据')));

    const noReason = build((m) => { m.advDoc.observables[0].reason = ''; });
    t('不接的观测没写理由 → 必红', auditCapabilities(noReason).fails.some((f) => f.includes('没写 reason')));

    const contradiction = build((m) => { m.advDoc.observables[0].wired = true; });
    t('advisory 砖里出现 wired 观测 → 必红', auditCapabilities(contradiction).fails.some((f) => f.includes('自相矛盾')));

    const notInBase = build((m) => { m.advDoc.disposition.reason = '理由变了'; });
    writeFileSync(join(notInBase, 'skill', 'wiring-baseline.json'), JSON.stringify({ pending: [], advisory: [] }));
    t('advisory 不在基线里 → 必红', auditCapabilities(notInBase).fails.some((f) => f.includes('不在 wiring-baseline')));

    const broken = build();
    writeFileSync(join(broken, 'bricks', 'oktool', 'capabilities.json'), '{"tool":');
    t('清单 JSON 损坏 → 必红', auditCapabilities(broken).fails.some((f) => f.includes('损坏')));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log(bad === 0 ? '\nRESULT: PASS 能力清单门禁 + 6 个必红样本全过' : `\nRESULT: FAIL ${bad} 项未过`);
  return bad === 0 ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--red-self-test') || process.argv.length <= 2) process.exit(runRedSelfTest());
  const root = resolve(arg('--root', REPO));
  const r = auditCapabilities(root);
  if (r.exitCode === 3) { console.error(r.fails.join('；')); process.exit(3); }
  console.log(`审能力清单：${root}（适配器 ${r.adapters} 块 / 接线 ${r.wiredBricks} / advisory ${r.advisoryBricks}）`);
  if (r.ok) { console.log('RESULT: PASS 能力清单与注册表、契约、基线三方一致'); process.exit(0); }
  for (const f of r.fails) console.log('  ✗ ' + f);
  console.log(`RESULT: FAIL ${r.fails.length} 处不一致`);
  process.exit(1);
}
