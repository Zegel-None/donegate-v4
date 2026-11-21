#!/usr/bin/env node
// Windows 优先的 DeepSeek Harness Web 插件包一键装配与安装/卸载器（免管理员权限、免编译，<= 220 行）
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderDshBundleCordisPatch, renderDshBundlePackageJson, renderDshHostIndexJs } from './bundle-templates.mjs';
import { renderDshClientBundleJs } from './client-bundle-gen.mjs';
import { normalizeLf, normalizeSlashes, resolveDshHome, resolveDshProfileDir } from './win-paths.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');
const SKILLS = ['donegate', 'donegate-judge', 'donegate-forge'];
const PATCH_BEGIN = '# --- BEGIN DONEGATE-V4 BUNDLE ---';
const PATCH_END = '# --- END DONEGATE-V4 BUNDLE ---';

export function buildDshBundleDirectory(projectRoot = REPO_ROOT, outDir = null) {
  const root = resolve(projectRoot);
  const bundleDir = outDir ? resolve(outDir) : join(root, '.donegate', 'dsh-bundle', 'dsh-donegate');
  mkdirSync(join(bundleDir, 'lib'), { recursive: true });
  mkdirSync(join(bundleDir, 'skills'), { recursive: true });

  writeFileSync(join(bundleDir, 'package.json'), renderDshBundlePackageJson(), 'utf8');
  writeFileSync(join(bundleDir, 'cordis.patch.yml'), renderDshBundleCordisPatch(root), 'utf8');
  writeFileSync(join(bundleDir, 'lib', 'index.js'), renderDshHostIndexJs(root), 'utf8');
  writeFileSync(join(bundleDir, 'lib', 'client.js'), renderDshClientBundleJs(), 'utf8');

  for (const sk of SKILLS) {
    const src = join(root, sk);
    if (existsSync(join(src, 'SKILL.md'))) {
      const dst = join(bundleDir, 'skills', sk);
      rmSync(dst, { recursive: true, force: true });
      cpSync(src, dst, { recursive: true });
    }
  }
  return { bundleDir, name: 'dsh-donegate' };
}

export function mergeCordisPatchText(existingText, projectRoot) {
  const clean = normalizeLf(existingText || '');
  const stripped = stripCordisPatchText(clean).trimEnd();
  const block = [
    PATCH_BEGIN,
    renderDshBundleCordisPatch(projectRoot).trim(),
    PATCH_END
  ].join('\n');
  return (stripped ? `${stripped}\n\n${block}\n` : `${block}\n`);
}

export function stripCordisPatchText(existingText) {
  const clean = normalizeLf(existingText || '');
  const start = clean.indexOf(PATCH_BEGIN);
  const end = clean.indexOf(PATCH_END);
  if (start < 0 || end < start) return clean;
  const before = clean.slice(0, start).trimEnd();
  const after = clean.slice(end + PATCH_END.length).trimStart();
  if (!before) return after ? `${after}\n` : '';
  return after ? `${before}\n${after}` : `${before}\n`;
}

export function installDshWebBundle(opts = {}) {
  const projectRoot = resolve(opts.projectRoot || REPO_ROOT);
  const profileName = String(opts.profile || 'web').trim() || 'web';
  const env = opts.env || process.env;
  const platform = opts.platform || process.platform;

  const dshHome = opts.dshHome
    ? resolve(opts.dshHome)
    : resolve(resolveDshHome(env, platform));
  const profileDir = opts.profileDir
    ? resolve(opts.profileDir)
    : resolve(resolveDshProfileDir(profileName, { ...env, DSH_HOME: dshHome }, platform));

  const { bundleDir } = buildDshBundleDirectory(projectRoot);
  const targetModDir = join(profileDir, 'node_modules', 'dsh-donegate');
  mkdirSync(join(profileDir, 'node_modules'), { recursive: true });
  rmSync(targetModDir, { recursive: true, force: true });
  cpSync(bundleDir, targetModDir, { recursive: true });

  for (const skRoot of [join(projectRoot, '.dsh', 'skills'), join(dshHome, 'skills')]) {
    mkdirSync(skRoot, { recursive: true });
    for (const sk of SKILLS) {
      const src = join(projectRoot, sk);
      if (existsSync(join(src, 'SKILL.md'))) {
        const dst = join(skRoot, sk);
        rmSync(dst, { recursive: true, force: true });
        cpSync(src, dst, { recursive: true });
      }
    }
  }

  const patchPath = join(profileDir, 'cordis.patch.yml');
  const prevPatch = existsSync(patchPath) ? readFileSync(patchPath, 'utf8') : '';
  if (prevPatch && !prevPatch.includes(PATCH_BEGIN)) {
    writeFileSync(join(profileDir, 'cordis.patch.donegate-prev.yml'), prevPatch, 'utf8');
  }
  const nextPatch = mergeCordisPatchText(prevPatch, projectRoot);
  writeFileSync(patchPath, nextPatch, 'utf8');

  return {
    ok: true,
    platform,
    dshHome: normalizeSlashes(dshHome),
    profileDir: normalizeSlashes(profileDir),
    targetModDir: normalizeSlashes(targetModDir),
    patchPath: normalizeSlashes(patchPath)
  };
}

export function uninstallDshWebBundle(opts = {}) {
  const profileName = String(opts.profile || 'web').trim() || 'web';
  const env = opts.env || process.env;
  const platform = opts.platform || process.platform;
  const dshHome = opts.dshHome ? resolve(opts.dshHome) : resolve(resolveDshHome(env, platform));
  const profileDir = opts.profileDir ? resolve(opts.profileDir) : resolve(resolveDshProfileDir(profileName, { ...env, DSH_HOME: dshHome }, platform));

  const targetModDir = join(profileDir, 'node_modules', 'dsh-donegate');
  if (existsSync(targetModDir)) rmSync(targetModDir, { recursive: true, force: true });
  const patchPath = join(profileDir, 'cordis.patch.yml');
  if (existsSync(patchPath)) {
    writeFileSync(patchPath, stripCordisPatchText(readFileSync(patchPath, 'utf8')), 'utf8');
  }
  return { ok: true, profileDir: normalizeSlashes(profileDir) };
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const getOpt = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && args[idx + 1] ? args[idx + 1] : null;
  };
  if (args.includes('--build-only')) {
    const out = buildDshBundleDirectory(REPO_ROOT, getOpt('--out'));
    console.log(`✓ 已构建 DSH Web 插件包 → ${normalizeSlashes(out.bundleDir)}`);
    process.exit(0);
  }
  if (args.includes('--uninstall')) {
    const res = uninstallDshWebBundle({ profile: getOpt('--profile') || 'web', dshHome: getOpt('--dsh-home') });
    console.log(`✓ 已从 DSH Web 配置卸载 dsh-donegate (${res.profileDir})`);
    process.exit(0);
  }
  const res = installDshWebBundle({
    projectRoot: REPO_ROOT,
    profile: getOpt('--profile') || 'web',
    dshHome: getOpt('--dsh-home')
  });
  console.log(`✓ 已将 DoneGate V4 (完结门) Web 插件装入 DSH：`);
  console.log(`  · 插件目录：${res.targetModDir}`);
  console.log(`  · 补丁配置：${res.patchPath}`);
  console.log(`  · 打开方式：启动 dsh --profile web 后，在会话顶部标签栏点击「完结门」（紧邻「对话」）即可切换画布并保留底部原生输入框！`);
}
