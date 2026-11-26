// Stage 19 · CBM 文件级加权图与个性化 PageRank 排序内核单测
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  estimateTokens,
  explainRank,
  loadRankGraph,
  personalizedPageRank,
  resolveCbmBinary,
  scoreSeeds
} from '../runner/core/index.mjs';

const REPO_ROOT = resolve(import.meta.dirname, '..');

function makeHandGraph(files, edges) {
  const idx = new Map(files.map((f, i) => [f, i]));
  const out = files.map(() => new Map());
  for (const [from, to, w] of edges) {
    out[idx.get(from)].set(idx.get(to), w);
  }
  return { files, idx, out };
}

describe('Stage 19 · CBM 图排序内核 (cbm-rank)', () => {
  it('① 3 节点手造图 PPR 概率和为 1 且种子节点分最高', () => {
    const graph = makeHandGraph(['a.mjs', 'b.mjs', 'c.mjs'], [
      ['a.mjs', 'b.mjs', 1],
      ['b.mjs', 'c.mjs', 1],
      ['c.mjs', 'a.mjs', 1],
      ['b.mjs', 'a.mjs', 0.5]
    ]);
    const seeds = new Map([['a.mjs', 1]]);
    const ranks = personalizedPageRank(graph, seeds);
    expect(ranks).toBeInstanceOf(Float64Array);
    expect(ranks.length).toBe(3);
    const sum = ranks[0] + ranks[1] + ranks[2];
    expect(sum).toBeCloseTo(1, 6);
    expect(ranks[0]).toBeGreaterThan(ranks[1]);
    expect(ranks[0]).toBeGreaterThan(ranks[2]);

    const exp = explainRank(graph, seeds, 'b.mjs');
    expect(exp.seedTerms).toEqual([]);
    expect(exp.via[0]).toEqual({ from: 'a.mjs', type: 'EDGE' });
  });

  it('② 链式图 A→B→C 仅种子 A 时传播至 C（C > 0 且 A > B > C）', () => {
    const graph = makeHandGraph(['A.mjs', 'B.mjs', 'C.mjs'], [
      ['A.mjs', 'B.mjs', 1],
      ['B.mjs', 'C.mjs', 1]
    ]);
    const ranks = personalizedPageRank(graph, new Map([['A.mjs', 1]]), { alpha: 0.15 });
    const sum = ranks[0] + ranks[1] + ranks[2];
    expect(sum).toBeCloseTo(1, 6);
    expect(ranks[2]).toBeGreaterThan(0);
    expect(ranks[0]).toBeGreaterThan(ranks[1]);
    expect(ranks[1]).toBeGreaterThan(ranks[2]);
  });

  it('边界条件：全停用词返回空种子、空种子 PPR 返回零向量、estimateTokens 按 ceil(len/3)', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abc')).toBe(1);
    expect(estimateTokens('abcd')).toBe(2);

    const emptySeeds = scoreSeeds(REPO_ROOT, 'the a to of and for in fix feat add update', {
      handle: null,
      files: ['runner/core/cbm-rank.mjs'],
      fileHeaders: { 'runner/core/cbm-rank.mjs': 'rank kernel' }
    });
    expect(emptySeeds.size).toBe(0);

    const graph = makeHandGraph(['x.mjs', 'y.mjs'], [['x.mjs', 'y.mjs', 1]]);
    const zeroVec = personalizedPageRank(graph, emptySeeds);
    expect(Array.from(zeroVec)).toEqual([0, 0]);
    expect(loadRankGraph(resolve(REPO_ROOT, 'non-existent-dir-stage19-xyz'))).toBeNull();
  });

  it('③ 真仓查询「承重接口 Kneedle」在默认与调优 alpha 下前 5 均含 runner/core/cockpit-cbm.mjs', () => {
    if (!resolveCbmBinary(REPO_ROOT)) return;
    const graph = loadRankGraph(REPO_ROOT);
    expect(graph).not.toBeNull();
    expect(graph.files.length).toBeGreaterThan(150);

    const seeds = scoreSeeds(REPO_ROOT, '承重接口 Kneedle');
    expect(seeds.size).toBeGreaterThan(0);

    for (const alpha of [0.15, 0.65]) {
      const scores = personalizedPageRank(graph, seeds, { alpha });
      const top5 = graph.files
        .map((file, i) => ({ file, score: scores[i] }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((x) => x.file);
      expect(top5).toContain('runner/core/cockpit-cbm.mjs');
    }

    const explained = explainRank(graph, seeds, 'runner/core/cockpit-cbm.mjs');
    expect(explained.via.some((v) => v.from === 'runner/core/cbm-export-truth.mjs')).toBe(true);
  });

  it('④ 真仓全图单次 PPR 耗时 < 300ms', () => {
    if (!resolveCbmBinary(REPO_ROOT)) return;
    const graph = loadRankGraph(REPO_ROOT);
    const seeds = scoreSeeds(REPO_ROOT, '承重接口 Kneedle');
    const t0 = performance.now();
    const scores = personalizedPageRank(graph, seeds);
    const elapsedMs = performance.now() - t0;
    expect(scores.length).toBe(graph.files.length);
    expect(elapsedMs).toBeLessThan(300);
  });
});
