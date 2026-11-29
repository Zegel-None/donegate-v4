// @dg-private-only
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveCbmBinary } from '../runner/core/index.mjs';
import {
  buildGitDataset,
  retrieveFts,
  retrieveGrep,
  retrieveLocate,
  runNavEval,
  scoreRun
} from '../tools/cockpit-nav-eval.mjs';

const REPO_ROOT = resolve(import.meta.dirname, '..');

describe('Stage 18 · 驾驶舱导航评测基准 (cockpit-nav-eval)', () => {
  it('buildGitDataset 只包含现存生产 .mjs 文件且每题 1–3 个答案并去重', () => {
    const items = buildGitDataset(REPO_ROOT, { maxCommits: 400, maxQuestions: 150, save: false });
    expect(items.length).toBeGreaterThanOrEqual(50);
    expect(items.length).toBeLessThanOrEqual(150);

    const seenQueries = new Set();
    for (const item of items) {
      expect(item.query.length).toBeGreaterThan(0);
      expect(seenQueries.has(item.query)).toBe(false);
      seenQueries.add(item.query);
      expect(item.gold.length).toBeGreaterThanOrEqual(1);
      expect(item.gold.length).toBeLessThanOrEqual(3);
      for (const f of item.gold) {
        expect(f).toMatch(/^(?:runner|skill|tools)\/.*\.mjs$/);
        expect(f).not.toMatch(/(?:^|\/)tests\/|-fixtures\.mjs$/);
        expect(existsSync(join(REPO_ROOT, f))).toBe(true);
      }
    }
  });

  it('scoreRun 对构造样例精确算出 Recall@1/@5/@10、MRR 与 token 均值', () => {
    const samples = [
      { retrieved: ['a.mjs', 'b.mjs'], gold: ['a.mjs'], outputChars: 300, ms: 10 },
      { retrieved: ['x.mjs', 'y.mjs', 'c.mjs'], gold: ['c.mjs'], outputChars: 151, ms: 20 },
      { retrieved: ['1', '2', '3', '4', '5', '6', 'd.mjs'], gold: ['d.mjs'], outputChars: 0, ms: 30 },
      { retrieved: ['z.mjs'], gold: ['missing.mjs'], outputChars: 90, ms: 40 }
    ];
    const metrics = scoreRun(samples);
    expect(metrics.count).toBe(4);
    expect(metrics.recallAt1).toBeCloseTo(1 / 4, 6);
    expect(metrics.recallAt5).toBeCloseTo(2 / 4, 6);
    expect(metrics.recallAt10).toBeCloseTo(3 / 4, 6);
    expect(metrics.mrr).toBeCloseTo((1 + 1 / 3 + 1 / 7 + 0) / 4, 6);
    expect(metrics.avgTokens).toBeCloseTo((100 + 51 + 0 + 30) / 4, 6);
    expect(metrics.avgMs).toBeCloseTo(25, 6);

    const single = scoreRun(['u.mjs', 'v.mjs'], ['v.mjs']);
    expect(single.recallAt1).toBe(0);
    expect(single.recallAt5).toBe(1);
    expect(single.mrr).toBeCloseTo(0.5, 6);
  });

  it('retrieveGrep 与 retrieveFts 对确定性查询 kneedleElbowCount 均在 Top-5 召回真实定义文件', () => {
    const grepTop5 = retrieveGrep(REPO_ROOT, 'kneedleElbowCount', 5);
    expect(grepTop5.length).toBeGreaterThan(0);
    expect(grepTop5.some((f) => f === 'runner/core/cbm-export-truth.mjs' || f === 'runner/core/cockpit-cbm.mjs')).toBe(true);
    expect(grepTop5).toContain('runner/core/cbm-export-truth.mjs');

    const ftsTop5 = retrieveFts(REPO_ROOT, 'kneedleElbowCount', 5);
    if (resolveCbmBinary(REPO_ROOT)) {
      expect(ftsTop5.length).toBeGreaterThan(0);
      expect(ftsTop5).toContain('runner/core/cbm-export-truth.mjs');
    }

    if (resolveCbmBinary(REPO_ROOT)) {
      const locateTop5 = retrieveLocate(REPO_ROOT, 'kneedleElbowCount', 5);
      expect(locateTop5.length).toBeGreaterThan(0);
      expect(locateTop5).toContain('runner/core/cbm-export-truth.mjs');
    }
  });

  it('hidden-deps.json 至少 12 题且所有答案文件在 HEAD 存在', () => {
    const hiddenPath = join(REPO_ROOT, 'tests', 'cockpit-nav-eval', 'hidden-deps.json');
    const items = JSON.parse(readFileSync(hiddenPath, 'utf8'));
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThanOrEqual(12);
    for (const item of items) {
      expect(typeof item.query).toBe('string');
      expect(item.query.length).toBeGreaterThan(0);
      expect(Array.isArray(item.gold) && item.gold.length).toBeGreaterThanOrEqual(1);
      expect(typeof item.note).toBe('string');
      expect(item.note.length).toBeGreaterThan(0);
      for (const f of item.gold) {
        expect(existsSync(join(REPO_ROOT, f))).toBe(true);
      }
    }
  });

  it('CLI 在空目录/无 CBM 时返回退出码 3 且不写出 dataset 缓存', () => {
    const emptyDir = mkdtempSync(join(tmpdir(), 'dg-nav-empty-'));
    try {
      const res = spawnSync(process.execPath, [join(REPO_ROOT, 'tools', 'cockpit-nav-eval.mjs'), '--root', emptyDir], {
        encoding: 'utf8',
        windowsHide: true
      });
      expect(res.status).toBe(3);
      expect(existsSync(join(emptyDir, '.donegate', 'nav-eval', 'dataset.json'))).toBe(false);
    } finally {
      rmSync(emptyDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }, 30000);

  it('S8 棘轮：baseline.json 结构合法，且全集 locate Recall@5 不低于基线容差下限、平均输出 token 不高于 grep 基线', () => {
    const basePath = join(REPO_ROOT, 'tests', 'cockpit-nav-eval', 'baseline.json');
    expect(existsSync(basePath)).toBe(true);
    const baseline = JSON.parse(readFileSync(basePath, 'utf8'));
    const baseR5 = Number(baseline?.locate?.all?.recallAt5);
    const tol = Number(baseline?.tolerance ?? 0.02);
    const grepAvgTok = Number(baseline?.grep?.all?.avgTokens);
    expect(Number.isFinite(baseR5) && baseR5 > 0 && baseR5 <= 1).toBe(true);
    expect(Number.isFinite(tol) && tol >= 0 && tol <= 0.05).toBe(true);
    expect(Number.isFinite(grepAvgTok) && grepAvgTok > 0).toBe(true);

    if (!resolveCbmBinary(REPO_ROOT)) return;

    const report = runNavEval(REPO_ROOT, { k: baseline.k || 10, only: ['locate'], saveDataset: false });
    const actualR5 = report?.results?.locate?.all?.recallAt5 ?? 0;
    const actualTok = report?.results?.locate?.all?.avgTokens ?? Infinity;
    expect(actualR5).toBeGreaterThanOrEqual(baseR5 - tol);
    expect(actualTok).toBeLessThanOrEqual(grepAvgTok);
  }, 120000);
});
