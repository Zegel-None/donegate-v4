// @dg-private-only
import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dispatchCommand } from '../runner/donegate.mjs';
import {
  applyFlexibleReplacement,
  detectBareOmissionPlaceholders,
  unescapeOverEscapedSnippet
} from '../skill/lint-edit/flexible-patch.mjs';
import { checkUnclosedBracketBalance } from '../skill/lint-edit/header-hazards.mjs';
import { cmdLintEdit, lintEditedFiles } from '../skill/lint-edit.mjs';
import { buildViewerFocusedFileSlice } from '../runner/core/hermetic-capsule/viewer-slicer.mjs';

describe('Stage 33 Batch 2: flexible-patch 4-stage editor, bare omission guard, and viewer-focused file slice', () => {
  it('Stage 1-4 applyFlexibleReplacement handles exact, indent shift (LF & CRLF), token regex, ambiguity, omission block, and over-escaping', () => {
    const exactSrc = 'export function buildPath(name) {\n  return `/workspace/repo/${name}`;\n}\n';
    const rExact = applyFlexibleReplacement(
      exactSrc,
      'return `/workspace/repo/${name}`;',
      'return `/workspace/repo/$&/${name}`;'
    );
    expect(rExact.ok).toBe(true);
    expect(rExact.strategy).toBe('exact');
    expect(rExact.content).toContain('$&/${name}');

    const crlfSource = [
      'export class CartService {',
      '    computeSubtotal(items) {',
      '        const rate = 1.05;',
      '        return items.length * rate;',
      '    }',
      '}',
      ''
    ].join('\r\n');
    const oldOffBy2 = [
      '  computeSubtotal(items) {',
      '    const rate = 1.05;',
      '    return items.length * rate;',
      '  }'
    ].join('\n');
    const newOffBy2 = [
      '  computeSubtotal(items) {',
      '    if (items.length === 0) {',
      '      return 0;',
      '    }',
      '',
      '    const rate = 1.08;',
      '    return items.length * rate;',
      '  }'
    ].join('\n');
    const rFlex = applyFlexibleReplacement(crlfSource, oldOffBy2, newOffBy2);
    expect(rFlex.ok).toBe(true);
    expect(rFlex.strategy).toBe('flexible');
    expect(rFlex.eol).toBe('\r\n');
    expect(rFlex.content.includes('\r\n')).toBe(true);
    expect(rFlex.content).toContain('    computeSubtotal(items) {\r\n      if (items.length === 0) {\r\n        return 0;\r\n      }\r\n\r\n      const rate = 1.08;');

    const wrappedSrc = [
      'export function clampRange(',
      '  value,',
      '  minVal,',
      '  maxVal',
      ') {',
      '  return value < minVal ? minVal : (value > maxVal ? maxVal : value);',
      '}',
      ''
    ].join('\n');
    const singleLineOld = 'export function clampRange(value, minVal, maxVal) { return value < minVal ? minVal : (value > maxVal ? maxVal : value); }';
    const multiLineNew = 'export function clampRange(value, minVal, maxVal) {\n  return Math.min(maxVal, Math.max(minVal, value));\n}';
    const rToken = applyFlexibleReplacement(wrappedSrc, singleLineOld, multiLineNew);
    expect(rToken.ok).toBe(true);
    expect(rToken.strategy).toBe('token-regex');
    expect(rToken.content).toContain('  return Math.min(maxVal, Math.max(minVal, value));');

    const rWordBoundary = applyFlexibleReplacement('function f() { returna; }\n', 'return a;', 'return 1;');
    expect(rWordBoundary.ok).toBe(false);
    expect(rWordBoundary.reasonCode).toBe('NOT_FOUND');

    const dupSrc = 'function a() {\n  const v = 1;\n}\nfunction b() {\n  const v = 1;\n}\n';
    const rAmbExact = applyFlexibleReplacement(dupSrc, '  const v = 1;', '  const v = 2;');
    expect(rAmbExact.ok).toBe(false);
    expect(rAmbExact.reasonCode).toBe('AMBIGUOUS_MATCH');
    expect(rAmbExact.occurrences).toBe(2);

    const rAmbFlex = applyFlexibleReplacement(dupSrc, 'const v = 1;', 'const v = 2;');
    expect(rAmbFlex.ok).toBe(false);
    expect(rAmbFlex.reasonCode).toBe('AMBIGUOUS_MATCH');
    expect(rAmbFlex.occurrences).toBe(2);

    const rBlocked = applyFlexibleReplacement(
      exactSrc,
      '  return `/workspace/repo/${name}`;',
      '  (rest of methods ...)\n  return `/workspace/repo/${name}`;'
    );
    expect(rBlocked.ok).toBe(false);
    expect(rBlocked.reasonCode).toBe('OMISSION_PLACEHOLDER_BLOCKED');
    expect(rBlocked.placeholders).toContain('rest of methods ...');

    expect(detectBareOmissionPlaceholders('(unchanged code ...)\n[existing implementation ...]\n(其余代码保持不变...)')).toHaveLength(3);
    expect(detectBareOmissionPlaceholders('const { id, ...rest } = payload;\nconst merged = [...props, ...args];\nreturn { ...existing };')).toEqual([]);

    const rSpreadAllowed = applyFlexibleReplacement(
      exactSrc,
      '  return `/workspace/repo/${name}`;',
      '  const { prefix = "/workspace/repo", ...rest } = { name };\n  return `${prefix}/${rest.name}`;'
    );
    expect(rSpreadAllowed.ok).toBe(true);

    const targetForUnescape = 'export function greet(user) {\n\treturn "hello " + user;\n}\n';
    const doubleEscapedOld = 'export function greet(user) {\\n\\treturn \\"hello \\" + user;\\n}';
    const doubleEscapedNew = 'export function greet(user) {\\n\\treturn \\"hi \\" + user;\\n}';
    expect(unescapeOverEscapedSnippet(doubleEscapedOld, targetForUnescape)).toBe('export function greet(user) {\n\treturn "hello " + user;\n}');
    const literalEscSrc = 'const raw = "line1\\\\nline2";\n';
    expect(unescapeOverEscapedSnippet('const raw = "line1\\\\nline2";', literalEscSrc)).toBe('const raw = "line1\\\\nline2";');
    const rUnescaped = applyFlexibleReplacement(targetForUnescape, doubleEscapedOld, doubleEscapedNew);
    expect(rUnescaped.ok).toBe(true);
    expect(rUnescaped.unescaped).toBe(true);
    expect(rUnescaped.content).toBe('export function greet(user) {\n\treturn "hi " + user;\n}\n');
  });

  it('donegate.mjs patch-edit performs flexible replacement on disk, supports --dry-run, and auto-triggers lint-edit', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dg-s33-patch-'));
    try {
      mkdirSync(join(tmp, 'contracts/core-c'), { recursive: true });
      mkdirSync(join(tmp, 'runner/core'), { recursive: true });
      writeFileSync(join(tmp, 'contracts/core-c/contract.json'), JSON.stringify({ id: 'core-c', scope: ['runner/core/'], obligations: [] }));
      const targetRel = 'runner/core/sample-calc.mjs';
      const targetAbs = join(tmp, targetRel);
      writeFileSync(targetAbs, [
        'export function sumPositive(items) {',
        '    let total = 0;',
        '    for (const n of items) {',
        '        if (n > 0) total += n;',
        '    }',
        '    return total;',
        '}',
        ''
      ].join('\n'), 'utf8');

      const dryRes = dispatchCommand([
        'patch-edit', targetRel,
        '--old', '  if (n > 0) total += n;',
        '--new', '  if (n >= 1) {\n    total += n * 2;\n  }',
        '--dry-run', '--json'
      ], tmp);
      expect(dryRes.exitCode).toBe(0);
      expect(JSON.parse(dryRes.stdout).dryRun).toBe(true);
      expect(readFileSync(targetAbs, 'utf8')).toContain('if (n > 0) total += n;');

      const liveRes = dispatchCommand([
        'patch-edit', targetRel,
        '--old', '  if (n > 0) total += n;',
        '--new', '  if (n >= 1) {\n    total += n * 2;\n  }',
        '--json'
      ], tmp);
      expect(liveRes.exitCode).toBe(0);
      const liveReport = JSON.parse(liveRes.stdout);
      expect(liveReport.strategy).toBe('flexible');
      expect(liveReport.lint.exitCode).toBe(0);
      expect(liveReport.lint.files[0].physicalCapLines).toBe(350);
      expect(readFileSync(targetAbs, 'utf8')).toContain('        if (n >= 1) {\n          total += n * 2;\n        }');

      const blockedRes = dispatchCommand([
        'patch-edit', targetRel,
        '--old', 'return total;',
        '--new', '(rest of code ...)\nreturn total;'
      ], tmp);
      expect(blockedRes.exitCode).toBe(1);
      expect(blockedRes.stderr).toContain('OMISSION_PLACEHOLDER_BLOCKED');

      const badLintRes = dispatchCommand([
        'patch-edit', targetRel,
        '--old', 'return total;',
        '--new', 'try { work(); } catch (err) {}\nreturn total;'
      ], tmp);
      expect(badLintRes.exitCode).toBe(1);
      expect(badLintRes.stdout).toContain('C3:empty-catch');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('lint-edit catches bare omission placeholders and unclosed braces while exempting valid JS spread, regex, and templates', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dg-s33-lint-'));
    try {
      mkdirSync(join(tmp, 'runner/core'), { recursive: true });
      mkdirSync(join(tmp, 'src/ui'), { recursive: true });

      writeFileSync(join(tmp, 'src/ui/good-spread.jsx'), [
        'export function Panel({ title, ...rest }) {',
        '  const braceRe = /\\{[a-z]+/g;',
        '  const tpl = `head ${title ? "{ok}" : "[no]"}`;',
        '  return <section data-re={String(braceRe)} {...rest}>{tpl}</section>;',
        '}',
        ''
      ].join('\n'), 'utf8');
      const goodRes = lintEditedFiles(tmp, ['src/ui/good-spread.jsx']);
      expect(goodRes.exitCode).toBe(0);

      writeFileSync(join(tmp, 'src/ui/bare-elide.jsx'), [
        'export function CardList(props) {',
        '  (rest of methods ...)',
        '  return null;',
        '}',
        ''
      ].join('\n'), 'utf8');
      const elideRes = lintEditedFiles(tmp, ['src/ui/bare-elide.jsx']);
      expect(elideRes.exitCode).toBe(1);
      expect(elideRes.fails.some((f) => f.includes('C3:elide') && f.includes(':L2'))).toBe(true);

      writeFileSync(join(tmp, 'src/ui/unclosed-panel.tsx'), [
        'export function BrokenModal() {',
        '  if (true) {',
        '    return <div>open</div>;',
        '}',
        ''
      ].join('\n'), 'utf8');
      const braceFails = [];
      checkUnclosedBracketBalance('src/ui/unclosed-panel.tsx', readFileSync(join(tmp, 'src/ui/unclosed-panel.tsx'), 'utf8'), braceFails);
      expect(braceFails.length).toBe(1);
      expect(braceFails[0]).toContain('M1 括号/大括号未闭合失衡');
      const tsxLint = lintEditedFiles(tmp, ['src/ui/unclosed-panel.tsx']);
      expect(tsxLint.exitCode).toBe(1);
      expect(tsxLint.fails.some((f) => f.includes('括号/大括号未闭合失衡'))).toBe(true);

      writeFileSync(join(tmp, 'runner/core/headroom-ok.mjs'), 'export const VERSION_NUM = 1;\n', 'utf8');
      const cliOut = cmdLintEdit(tmp, { files: ['runner/core/headroom-ok.mjs'] });
      expect(cliOut.exitCode).toBe(0);
      expect(cliOut.stdout).toContain('物理 2/350 行');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('buildViewerFocusedFileSlice and cmdSlice render 6-digit 1-indexed skeleton + matched function body for >350-line non-focus files', () => {
    const bigLines = [
      'import { readFileSync } from "node:fs";',
      'export const MODULE_TAG = "viewer-demo";'
    ];
    for (let idx = 1; idx <= 20; idx++) {
      bigLines.push(`/** Section ${idx} processor */`);
      bigLines.push(`export function processBatch${idx}(input) {`);
      for (let b = 1; b <= 16; b++) {
        const needle = idx === 12 && b === 8 ? 'TARGET_LEXICAL_TOKEN_42' : `step_${idx}_${b}`;
        bigLines.push(`  const v${b} = "${needle}";`);
      }
      bigLines.push('  return input;');
      bigLines.push('}');
    }
    const bigSource = `${bigLines.join('\n')}\n`;
    expect(bigLines.length).toBeGreaterThan(380);

    const fullWhenFocused = buildViewerFocusedFileSlice('src/engine/heavy.mjs', bigSource, { isFocusSeed: true });
    expect(fullWhenFocused.sliced).toBe(false);
    expect(fullWhenFocused.content).toBe(bigSource);

    const sliced = buildViewerFocusedFileSlice('src/engine/heavy.mjs', bigSource, {
      maxFullLines: 350,
      lexicalTerms: ['TARGET_LEXICAL_TOKEN_42']
    });
    expect(sliced.sliced).toBe(true);
    expect(sliced.matchedBlocks.map((m) => m.name)).toEqual(['processBatch12']);
    expect(sliced.omittedRanges.length).toBeGreaterThan(2);
    expect(sliced.content).toContain('     1| import { readFileSync } from "node:fs";');
    expect(sliced.content).toMatch(/\n[ \d]{6}\| export function processBatch1\(input\) \{/);
    expect(sliced.content).toContain('TARGET_LEXICAL_TOKEN_42');
    expect(sliced.content).not.toContain('step_5_8');
    expect(sliced.content).toMatch(/\.\.\. \(lines \d+-\d+ omitted, use zoom src\/engine\/heavy\.mjs:\d+-\d+ --source to expand\) \.\.\./);

    const tmp = mkdtempSync(join(tmpdir(), 'dg-s33-slice-'));
    try {
      dispatchCommand(['init', '.'], tmp);
      mkdirSync(join(tmp, 'src/engine'), { recursive: true });
      writeFileSync(join(tmp, 'src/engine/heavy.mjs'), bigSource, 'utf8');
      writeFileSync(
        join(tmp, 'src/engine/entry.mjs'),
        'import { processBatch12 } from "./heavy.mjs";\nexport function runEntry(x) {\n  return processBatch12(x);\n}\n',
        'utf8'
      );
      dispatchCommand(['contract', 'new', 'eng-card', '--title', 'Engine Card', '--scope', 'src/engine/'], tmp);

      const capRes = dispatchCommand(['slice', 'eng-card', '--focus', 'entry.mjs', '--lexical', 'TARGET_LEXICAL_TOKEN_42', '--json'], tmp);
      expect(capRes.exitCode).toBe(0);
      const entryDoc = capRes.capsule.zeroHopFiles.find((f) => f.path === 'src/engine/entry.mjs');
      const heavyDoc = capRes.capsule.zeroHopFiles.find((f) => f.path === 'src/engine/heavy.mjs');
      expect(entryDoc.role).toBe('目标源码（全量）');
      expect(heavyDoc.role).toBe('骨架+词法聚焦切片');
      const md = readFileSync(join(tmp, '.donegate/capsules/eng-card.capsule.md'), 'utf8');
      expect(md).toContain('export function runEntry(x) {');
      expect(md).toContain('TARGET_LEXICAL_TOKEN_42');
      expect(md).toContain('--source to expand) ...');
      expect(md).not.toContain('step_3_8');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('supports patch-edit --spec <json> zero-escape multi-line regex and template literal patching (F-02 root fix)', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dg-s33-spec-'));
    try {
      mkdirSync(join(tmp, 'src'), { recursive: true });
      const targetRel = 'src/parser.mjs';
      writeFileSync(join(tmp, targetRel), 'export function parseId(s) {\n  return String(s).trim();\n}\n', 'utf8');
      const specRel = 'patch-spec.json';
      writeFileSync(join(tmp, specRel), JSON.stringify({
        file: targetRel,
        oldString: 'export function parseId(s) {\n  return String(s).trim();\n}',
        newString: 'export function parseId(s) {\n  const m = /^id_(\\d+)$/.exec(String(s));\n  return m ? `ID:${m[1]}` : "";\n}'
      }), 'utf8');
      const res = dispatchCommand(['patch-edit', '--spec', specRel, '--json'], tmp);
      expect(res.exitCode).toBe(0);
      const patched = readFileSync(join(tmp, targetRel), 'utf8');
      expect(patched).toContain('/^id_(\\d+)$/');
      expect(patched).toContain('`ID:${m[1]}`');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
