import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dispatchCommand } from '../runner/donegate.mjs';
import { appendChainEntry, readAndVerifyChain } from '../runner/core/chain.mjs';

describe('DoneGate V4 十二条命令与哈希链内核', () => {
  it('append-only 哈希链逐条校验 prevHash 与 seq 连续性', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dg-vitest-'));
    try {
      const a1 = appendChainEntry(dir, { kind: 'freeze', contractId: 'c1', signedBy: '业主' });
      const a2 = appendChainEntry(dir, { kind: 'verify-result', contractId: 'c1', result: 'pass' });
      expect(a1.ok).toBe(true);
      expect(a2.entry.seq).toBe(2);
      expect(readAndVerifyChain(dir).ok).toBe(true);

      // 篡改第一行应断链退 2
      const chainPath = join(dir, '.donegate', 'chain.jsonl');
      const lines = readFileSync(chainPath, 'utf8').trim().split('\n');
      const tampered = JSON.parse(lines[0]);
      tampered.signedBy = '冒充者';
      writeFileSync(chainPath, JSON.stringify(tampered) + '\n' + lines[1] + '\n');
      const broken = readAndVerifyChain(dir);
      expect(broken.ok).toBe(false);
      expect(broken.exitCode).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('init / contract new / gaps / graph 三档覆盖率均按规格返回退出码', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dg-vitest2-'));
    try {
      expect(dispatchCommand(['init', '.'], dir).exitCode).toBe(0);
      expect(dispatchCommand(['init', '.'], dir).exitCode).toBe(3);
      expect(dispatchCommand(['contract', 'new', 'c1', '--title', '测试', '--scope', 'src/a.mjs'], dir).exitCode).toBe(0);
      mkdirSync(join(dir, 'src'), { recursive: true });
      writeFileSync(join(dir, 'src/a.mjs'), 'export const a = 1;\n');
      writeFileSync(join(dir, 'src/b.mjs'), 'export const b = 2;\n');
      const g2 = dispatchCommand(['graph'], dir);
      expect(g2.exitCode).toBe(0);
      expect(g2.tier).toBe(2); // 50% -> 二档图
      const gaps = dispatchCommand(['gaps', '--json'], dir);
      expect(gaps.exitCode).toBe(0);
      expect(JSON.parse(gaps.stdout).length).toBeGreaterThan(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
