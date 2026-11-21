import { describe, it, expect } from 'vitest';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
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

  it('§四 三条禁令、虚假隔离声明、三色依赖边与门 2.8 / 链 F / 链 G 均按规格拦截', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dg-vitest3-'));
    try {
      expect(dispatchCommand(['init', '.'], dir).exitCode).toBe(0);
      // 1. 三色依赖边：a->b (实线), a->c (虚线), a->d (红线)
      mkdirSync(join(dir, 'src'), { recursive: true });
      writeFileSync(join(dir, 'src/a.mjs'), 'import "./b.mjs";\nimport "./d.mjs";\nexport const a = 1;\n');
      writeFileSync(join(dir, 'src/b.mjs'), 'export const b = 2;\n');
      writeFileSync(join(dir, 'src/c.mjs'), 'export const c = 3;\n');
      writeFileSync(join(dir, 'src/d.mjs'), 'export const d = 4;\n');
      dispatchCommand(['contract', 'new', 'ca', '--title', 'A', '--scope', 'src/a.mjs', '--depends-on', 'cb,cc'], dir);
      dispatchCommand(['contract', 'new', 'cb', '--title', 'B', '--scope', 'src/b.mjs'], dir);
      dispatchCommand(['contract', 'new', 'cc', '--title', 'C', '--scope', 'src/c.mjs'], dir);
      dispatchCommand(['contract', 'new', 'cd', '--title', 'D', '--scope', 'src/d.mjs'], dir);
      const g = dispatchCommand(['graph'], dir);
      expect(g.exitCode).toBe(0);
      expect(g.edges.solid).toEqual([{ from: 'ca', to: 'cb' }]);
      expect(g.edges.dashed).toEqual([{ from: 'ca', to: 'cc' }]);
      expect(g.edges.red).toEqual([{ from: 'ca', to: 'cd' }]);
      expect(g.stdout).toContain('实线 1 条 | 虚线 1 条 | 红线 1 条');

      // 2. 虚假隔离声称 → check 退 2
      const cj = JSON.parse(readFileSync(join(dir, 'contracts/cb/contract.json'), 'utf8'));
      cj.why = 'test';
      cj.obligations = [{
        id: 'ob-ban', kind: 'command', command: 'node -e "process.exit(0)" || true', expect: { exitCode: 0 },
        required: true, claim: 'x', observable: 'y', scope: 'z', inputClasses: ['正常'], servesSuccessCriterion: 's'
      }];
      writeFileSync(join(dir, 'contracts/cb/contract.json'), JSON.stringify(cj, null, 2));
      dispatchCommand(['contract', 'freeze', 'cb', '--by', '业主'], dir);
      expect(dispatchCommand(['check', 'cb', '--allow-dirty'], dir).exitCode).toBe(2);

      // 3. 链 G 60 天未复核意图 → evaluateGate2 / check 退 1
      cj.obligations[0].command = 'node -e "process.exit(0)"';
      writeFileSync(join(dir, 'contracts/cb/contract.json'), JSON.stringify(cj, null, 2));
      dispatchCommand(['contract', 'freeze', 'cb', '--by', '业主'], dir);
      writeFileSync(join(dir, 'INTENT.md'), readFileSync(join(dir, 'INTENT.md'), 'utf8') + '\n<!-- reviewed: 2020-01-01 by 业主 -->\n');
      const staleIntentRes = dispatchCommand(['check', 'cb', '--allow-dirty'], dir);
      expect(staleIntentRes.exitCode).toBe(1);
      expect(staleIntentRes.stderr).toContain('意图已超过');

      // 4. 虚假隔离声称 runner.json → 退 2
      writeFileSync(join(dir, '.donegate/runner.json'), JSON.stringify({
        isolation: 'seccomp', dimensions: { file: true, network: false }
      }));
      const fakeIsoRes = dispatchCommand(['check', 'cb', '--allow-dirty'], dir);
      expect(fakeIsoRes.exitCode).toBe(2);
      expect(fakeIsoRes.stderr).toContain('隔离校验失败');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('--help 不得执行命令，布尔标志不吞位置参数，且 --allow-dirty 证据禁进通过数与复核包', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dg-vitest4-'));
    try {
      // 1. init --help / handover --help 不落盘
      const h1 = dispatchCommand(['init', '--help'], dir);
      const h2 = dispatchCommand(['handover', '-h'], dir);
      expect(h1.exitCode).toBe(0);
      expect(h2.exitCode).toBe(0);
      expect(existsSync(join(dir, 'INTENT.md'))).toBe(false);
      expect(existsSync(join(dir, 'HANDOVER.md'))).toBe(false);

      // 2. --allow-dirty 跑在有未提交改动的 git 仓：不吞位置参数、status 计「无法判断」、verify pack 退 3
      dispatchCommand(['init', '.'], dir);
      mkdirSync(join(dir, 'src'), { recursive: true });
      writeFileSync(join(dir, 'src/a.mjs'), 'export const a = 1;\n');
      dispatchCommand(['contract', 'new', 'ca', '--title', 'A', '--scope', 'src/a.mjs'], dir);
      const caPath = join(dir, 'contracts/ca/contract.json');
      const ca = JSON.parse(readFileSync(caPath, 'utf8'));
      ca.why = 'test';
      ca.obligations = [{
        id: 'o1', kind: 'command', command: 'node -e "process.exit(0)"', expect: { exitCode: 0 },
        required: true, claim: 'ok', observable: 'exit 0', scope: 'src/a.mjs', inputClasses: ['正常'], servesSuccessCriterion: 's'
      }];
      writeFileSync(caPath, JSON.stringify(ca, null, 2));
      spawnSync('git', ['-C', dir, 'init', '-q']);
      spawnSync('git', ['-C', dir, 'config', 'user.email', 't@local']);
      spawnSync('git', ['-C', dir, 'config', 'user.name', 'T']);
      spawnSync('git', ['-C', dir, 'add', '.']);
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);
      dispatchCommand(['contract', 'freeze', 'ca', '--by', '业主'], dir);

      // 布尔标志 --allow-dirty 放在位置参数 ca 前面，仍能解析到 ca
      const dirtyCheck = dispatchCommand(['check', '--allow-dirty', 'ca'], dir);
      expect(dirtyCheck.exitCode).toBe(0);
      const st = dispatchCommand(['status'], dir);
      expect(st.stdout).toContain('无法判断 1');
      expect(st.stdout).toContain('通过 0');
      const pk = dispatchCommand(['verify', 'pack', 'ca'], dir);
      expect(pk.exitCode).toBe(3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('verify pack 多契约同批提交不误报越界、保留跨 scope 源码 diff、且拒绝空提交伪造 diff', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dg-vitest5-'));
    try {
      dispatchCommand(['init', '.'], dir);
      writeFileSync(join(dir, '.gitignore'), '.donegate/\n');
      mkdirSync(join(dir, 'src'), { recursive: true });
      writeFileSync(join(dir, 'src/a.mjs'), 'export const a = 1;\n');
      writeFileSync(join(dir, 'src/b.mjs'), 'export const b = 1;\n');
      dispatchCommand(['contract', 'new', 'ca', '--title', 'A', '--scope', 'src/a.mjs'], dir);
      dispatchCommand(['contract', 'new', 'cb', '--title', 'B', '--scope', 'src/b.mjs'], dir);
      for (const id of ['ca', 'cb']) {
        const p = join(dir, `contracts/${id}/contract.json`);
        const c = JSON.parse(readFileSync(p, 'utf8'));
        c.why = 'test';
        c.obligations = [{
          id: 'o1', kind: 'command', command: 'node -e "process.exit(0)"', expect: { exitCode: 0 },
          required: true, claim: 'ok', observable: 'exit 0', scope: `src/${id[1]}.mjs`, inputClasses: ['正常'], servesSuccessCriterion: 's'
        }];
        writeFileSync(p, JSON.stringify(c, null, 2));
      }
      spawnSync('git', ['-C', dir, 'init', '-q']);
      spawnSync('git', ['-C', dir, 'config', 'user.email', 't@local']);
      spawnSync('git', ['-C', dir, 'config', 'user.name', 'T']);
      spawnSync('git', ['-C', dir, 'add', '.']);
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);
      dispatchCommand(['contract', 'freeze', 'ca', '--by', '业主'], dir);
      dispatchCommand(['contract', 'freeze', 'cb', '--by', '业主'], dir);
      spawnSync('git', ['-C', dir, 'add', '.']);
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'freeze both']);

      // 多契约同批改码提交（ca + cb 都在同一提交内，外加未声明文件 src/extra.mjs）
      writeFileSync(join(dir, 'src/a.mjs'), 'export const a = 2;\n');
      writeFileSync(join(dir, 'src/b.mjs'), 'export const b = 2;\n');
      writeFileSync(join(dir, 'src/extra.mjs'), 'export const ex = 1;\n');
      spawnSync('git', ['-C', dir, 'add', '.']);
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'impl both']);

      expect(dispatchCommand(['check', 'ca'], dir).exitCode).toBe(0);
      const pk = dispatchCommand(['verify', 'pack', 'ca'], dir);
      expect(pk.exitCode).toBe(0);
      const diffBody = readFileSync(join(pk.packDir, 'diff/ca.diff'), 'utf8');
      expect(diffBody).toContain('src/a.mjs');
      expect(diffBody).toContain('src/extra.mjs'); // 不隐藏越界代码改动！
      expect(diffBody).not.toContain('contracts/cb/'); // 剥离无关契约元信息噪音

      // 空提交后显式 --base HEAD~1 指定空 diff 范围必须退 3，不得生成伪造 diff
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-q', '-m', 'empty']);
      const pkEmpty = dispatchCommand(['verify', 'pack', 'ca', '--base', 'HEAD~1', '--head', 'HEAD'], dir);
      expect(pkEmpty.exitCode).toBe(3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('全流程命令机械触发分阶段缩进进度卡：动态读取项目模块名、实时递增且脏运行不虚涨', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dg-vitest6-'));
    const grabPct = (txt) => {
      const m = String(txt || '').match(/DoneGate · 验收进度\s+[█░]{10}\s+(\d+)%/);
      return m ? Number(m[1]) : null;
    };
    try {
      const rInit = dispatchCommand(['init', '.'], dir);
      expect(rInit.exitCode).toBe(0);
      expect(rInit.stdout).toContain('#### 📊 DoneGate · 验收进度');
      expect(rInit.stdout).toContain('  1-1 ✅');
      const pInit = grabPct(rInit.stdout);
      expect(pInit).toBe(5);

      mkdirSync(join(dir, 'app'), { recursive: true });
      writeFileSync(join(dir, '.gitignore'), '.donegate/\n');
      writeFileSync(join(dir, 'app/auth.mjs'), 'export const login = (u) => Boolean(u);\n');

      const rNew = dispatchCommand(['contract', 'new', 'auth-mod', '--title', '安卓登录鉴权', '--scope', 'app/auth.mjs'], dir);
      expect(rNew.exitCode).toBe(0);
      expect(rNew.stdout).toContain('  2-1 ⏳ 安卓登录鉴权');
      const pNew = grabPct(rNew.stdout);
      expect(pNew).toBe(10);

      const cPath = join(dir, 'contracts/auth-mod/contract.json');
      const c = JSON.parse(readFileSync(cPath, 'utf8'));
      c.why = '用户登录';
      c.obligations = [{
        id: 'login-ok', kind: 'command', command: 'node -e "import(\'./app/auth.mjs\').then(m=>process.exit(m.login(\'a\')?0:1))"',
        expect: { exitCode: 0 }, required: true, claim: '合法账号登录返回 true', observable: 'exit 0',
        scope: 'app/auth.mjs', inputClasses: ['正常'], servesSuccessCriterion: 's',
        breakPatch: { file: 'app/auth.mjs', from: 'Boolean(u)', to: 'false' }
      }];
      writeFileSync(cPath, JSON.stringify(c, null, 2));

      spawnSync('git', ['-C', dir, 'init', '-q']);
      spawnSync('git', ['-C', dir, 'config', 'user.email', 't@local']);
      spawnSync('git', ['-C', dir, 'config', 'user.name', 'T']);
      spawnSync('git', ['-C', dir, 'add', '.']);
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init']);

      const rFreeze = dispatchCommand(['contract', 'freeze', 'auth-mod', '--by', '业主'], dir);
      expect(rFreeze.exitCode).toBe(0);
      expect(rFreeze.stdout).toContain('🔒 「安卓登录鉴权」1 项验收标准已锁定');
      const pFreeze = grabPct(rFreeze.stdout);
      expect(pFreeze).toBeGreaterThan(pNew);

      // 脏工作区调试运行不得虚涨总进度
      writeFileSync(join(dir, 'app/dirty.txt'), 'uncommitted');
      const rDirty = dispatchCommand(['check', '--allow-dirty', 'auth-mod'], dir);
      expect(rDirty.stdout).toContain('⚠️ 脏工作区调试运行');
      expect(grabPct(rDirty.stdout)).toBe(pFreeze);
      rmSync(join(dir, 'app/dirty.txt'));

      spawnSync('git', ['-C', dir, 'add', '.']);
      spawnSync('git', ['-C', dir, '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'freeze']);

      const rCheck = dispatchCommand(['check', 'auth-mod'], dir);
      expect(rCheck.exitCode).toBe(0);
      expect(rCheck.stdout).toContain('✅ 「安卓登录鉴权」1/1 项检查通过');
      const pCheck = grabPct(rCheck.stdout);
      expect(pCheck).toBeGreaterThan(pFreeze);

      const rTeeth = dispatchCommand(['teeth', 'auth-mod', 'login-ok'], dir);
      expect(rTeeth.exitCode).toBe(0);
      expect(rTeeth.stdout).toContain('✅ [3-1]');
      const pTeeth = grabPct(rTeeth.stdout);
      expect(pTeeth).toBeGreaterThan(pCheck);

      const rHo = dispatchCommand(['handover'], dir);
      expect(rHo.exitCode).toBe(0);
      expect(rHo.stdout).toContain('✅ [4-2] 交接包 HANDOVER.md 已生成');
      expect(grabPct(rHo.stdout)).toBeGreaterThan(pTeeth);

      // 报忧三档验证：脏树退 3 含 ⚠️、禁令退 2 含 🚨
      writeFileSync(join(dir, 'app/temp.txt'), 'dirty');
      const rWarn3 = dispatchCommand(['check', 'auth-mod'], dir);
      expect(rWarn3.exitCode).toBe(3);
      expect(rWarn3.stderr).toContain('⚠️ DoneGate · 进度受阻（阻断提醒');
      rmSync(join(dir, 'app/temp.txt'));

      // 开放入口与防撒谎门禁：空口报喜退 1、命令失败报喜退 1、冒充百分比/通关退 2、带实跑证据才过且不改机械百分比
      const beforeNotePct = grabPct(dispatchCommand(['status'], dir).stdout);
      const noteCli = join(process.cwd(), 'skill/progress-note.mjs');
      const rEmptyGood = spawnSync(process.execPath, [noteCli, '--kind', 'good', '--stage', '2', '--title', '已完成真机实测', '--root', dir], { encoding: 'utf8' });
      expect(rEmptyGood.status).toBe(1);
      const rFailGood = spawnSync(process.execPath, [noteCli, '--kind', 'good', '--stage', '2', '--title', '已完成真机实测', '--verify-cmd', 'node -e "process.exit(1)"', '--root', dir], { encoding: 'utf8' });
      expect(rFailGood.status).toBe(1);
      const rSpoofGood = spawnSync(process.execPath, [noteCli, '--kind', 'worry', '--stage', '2', '--title', '总进度 100% 全部通关', '--root', dir], { encoding: 'utf8' });
      expect(rSpoofGood.status).toBe(2);

      const rGoodNote = spawnSync(process.execPath, [noteCli, '--kind', 'good', '--stage', '2', '--title', '已完成华为机型真机冷启动实测', '--verify-cmd', 'node -e "process.exit(0)"', '--root', dir], { encoding: 'utf8' });
      expect(rGoodNote.status).toBe(0);
      expect(rGoodNote.stdout).toContain('  2-💬 ✅ [补充·已验真] 已完成华为机型真机冷启动实测');
      const rWorryNote = spawnSync(process.execPath, [noteCli, '--kind', 'worry', '--stage', '3', '--title', '弱网 3G 下登录超时待优化', '--root', dir], { encoding: 'utf8' });
      expect(rWorryNote.status).toBe(0);
      expect(rWorryNote.stdout).toContain('  3-💬 ⚠️ [报忧] 弱网 3G 下登录超时待优化');
      expect(grabPct(rWorryNote.stdout)).toBe(beforeNotePct);

      const rVerifyNotes = spawnSync(process.execPath, [noteCli, '--verify-all', '--rerun', '--root', dir], { encoding: 'utf8' });
      expect(rVerifyNotes.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('超大项目（>6 模块）自动折叠聊天进度、每次刷新并输出离线交互 HTML 看板、且 handover 吐出高熵注入块', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dg-vitest7-'));
    try {
      dispatchCommand(['init', '.'], dir);
      for (let i = 1; i <= 8; i++) {
        dispatchCommand(['contract', 'new', `mod-${i}`, '--title', `核心业务模块 ${i}`], dir);
      }
      const st = dispatchCommand(['status'], dir);
      expect(st.exitCode).toBe(0);
      expect(st.stdout).toContain('已自动折叠');
      expect(st.stdout).toContain('.donegate/dashboard.html');
      const dashHtml = readFileSync(join(dir, '.donegate', 'dashboard.html'), 'utf8');
      expect(dashHtml).toContain('DoneGate 全景看板');
      expect(dashHtml).toContain('focusNode');
      expect(dashHtml).toContain('核心业务模块 8');

      const ho = dispatchCommand(['handover'], dir);
      expect(ho.exitCode).toBe(0);
      expect(ho.stdout).toContain('下一棒直接注入上下文块');
      expect(ho.stdout).toContain('1. 项目与红线：本项目核心目标是');
      expect(ho.stdout).toContain('3. 本轮唯一目标：请接手契约');
      expect(ho.stdout).toContain('.donegate/dashboard.html');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
