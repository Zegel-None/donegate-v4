// 生成 DSH Bundle 的 package.json、Windows/POSIX 自适应 cordis.patch.yml 与服务端入口（<= 220 行）
import { normalizeSlashes, toSafeFileUrl } from './win-paths.mjs';

export function renderDshBundlePackageJson() {
  return JSON.stringify({
    name: 'dsh-donegate',
    version: '0.4.0',
    private: true,
    license: 'MIT',
    description: 'DoneGate V4 (完结门) native Web UI bundle for DeepSeek Harness: visual kanban, deterministic workflow gates, and Quote-driven Super-Agent dispatch.',
    type: 'module',
    main: 'lib/index.js',
    exports: {
      '.': './lib/index.js',
      './client': './lib/client.js',
      './package.json': './package.json'
    },
    files: ['lib', 'cordis.patch.yml', 'skills'],
    dsh: {
      bundle: {
        patch: './cordis.patch.yml'
      },
      client: {
        platform: 'web',
        inject: [
          '@deepseek-ai/dsh-client-locale',
          '@deepseek-ai/dsh-client-ui-renderer',
          '@deepseek-ai/dsh-client-ui-conversation',
          '@deepseek-ai/dsh-client-ui-slots'
        ]
      },
      manifestVersion: 1
    },
    engines: {
      node: '>=22.19.0 || >=24.0.0',
      dsh: '>=0.2.1-alpha.2'
    }
  }, null, 2) + '\n';
}

export function renderDshBundleCordisPatch(projectRoot) {
  const safeRoot = normalizeSlashes(projectRoot);
  return `# DoneGate V4 (完结门) DSH Web Bundle 配置层（自动识别 Windows pwsh-sandbox 与 Linux/macOS bash-sandbox）
- insert:
    - id: dsh-donegate
      name: dsh-donegate
      config:
        projectRoot: "${safeRoot}"
    - id: dsh-donegate-router-preset
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: dsh-donegate-router
        name: 完结门 · Super Agent 主调度
        description: 承接画布蓝色引用胶囊与全局指令，不直接改业务文件，负责指派 Worker 子代理挂载开发流执行并以零废话微卡回传。
        order: 85
        plugins:
          - id: agent-instructions
            name: '@deepseek-ai/dsh-agent-instructions'
            config:
              maxBytes: 65536
          - id: time-context
            name: '@deepseek-ai/dsh-time-context'
          - id: tool-fs
            name: '@deepseek-ai/dsh-tool-fs'
            config:
              write: false
              edit: false
          - id: skill-filesystem
            name: '@deepseek-ai/dsh-skill-filesystem'
          - id: tool-skill
            name: '@deepseek-ai/dsh-tool-skill'
          - id: delegation
            name: cordis:group
            group: true
            isolate:
              workflowEngine: true
            config:
              - id: tool-subagent-control
                name: '@deepseek-ai/dsh-tool-subagent-control'
              - id: tool-subagent
                name: '@deepseek-ai/dsh-tool-subagent'
                config:
                  provider: spawn
                  toolName: subagent
                  modelSelection: true
                  modelDiscovery: true
                  agentPreset: dsh-donegate-worker
    - id: dsh-donegate-worker-preset
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: dsh-donegate-worker
        name: 完结门 · 工作流施工工兵
        description: 由 Super Agent 派工调用，在授权契约 scope 内修改代码并接受完结门 0/1/2/3 确定性门禁验真。
        order: 86
        plugins:
          - id: agent-instructions
            name: '@deepseek-ai/dsh-agent-instructions'
            config:
              maxBytes: 65536
          - id: time-context
            name: '@deepseek-ai/dsh-time-context'
          - id: shell
            name: cordis:group
            group: true
            isolate:
              shell: true
            config:
              - id: bash-sandbox
                name: '@deepseek-ai/dsh-bash-sandbox'
                disabled: !!js process.platform === 'win32'
                config:
                  timeoutMs: 10000
                  maxTimeoutMs: 60000
              - id: pwsh-sandbox
                name: '@deepseek-ai/dsh-pwsh-sandbox'
                disabled: !!js process.platform !== 'win32'
                config:
                  timeoutMs: 10000
                  maxTimeoutMs: 60000
              - id: tool-bash
                name: '@deepseek-ai/dsh-tool-bash'
                disabled: !!js process.platform === 'win32'
              - id: tool-pwsh
                name: '@deepseek-ai/dsh-tool-pwsh'
                disabled: !!js process.platform !== 'win32'
          - id: tool-fs
            name: '@deepseek-ai/dsh-tool-fs'
          - id: tool-fs-search
            name: '@deepseek-ai/dsh-tool-fs-search'
          - id: tool-jobs
            name: '@deepseek-ai/dsh-tool-jobs'
          - id: skill-filesystem
            name: '@deepseek-ai/dsh-skill-filesystem'
          - id: tool-skill
            name: '@deepseek-ai/dsh-tool-skill'
    - id: dsh-donegate-judge-preset
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: dsh-donegate-judge
        name: 完结门 · 只读异构盲审官
        description: 仅读取 verify pack 五要素输出 pass/fail/unknown，物理关闭文件写权限（严守写判分离 G-10）。
        order: 87
        plugins:
          - id: time-context
            name: '@deepseek-ai/dsh-time-context'
          - id: tool-fs
            name: '@deepseek-ai/dsh-tool-fs'
            config:
              write: false
              edit: false
          - id: skill-filesystem
            name: '@deepseek-ai/dsh-skill-filesystem'
          - id: tool-skill
            name: '@deepseek-ai/dsh-tool-skill'
`;
}

export function renderDshHostIndexJs(projectRoot) {
  const routesModuleUrl = toSafeFileUrl(`${normalizeSlashes(projectRoot).replace(/\/+$/, '')}/runner/dsh/host-routes.mjs`);
  const cleanRoot = normalizeSlashes(projectRoot);
  return `// DSH 0.2.2-rc.5 Host 端插件入口（自动通过 file:// URL 安全加载 Windows/POSIX 下的完结门内核路由）
export const name = 'dsh-donegate';
export const inject = ['webServer'];

export async function apply(ctx, config) {
  const root = (config && config.projectRoot) || ${JSON.stringify(cleanRoot)};
  const mod = await import(${JSON.stringify(routesModuleUrl)});
  const handleRoute = mod.createDoneGateWebRouteHandler(root);

  const disposeRoute = ctx.webServer.register({
    kind: 'prefix',
    path: '/donegate',
    handler: async (req, res) => {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      if (!u.pathname.startsWith('/donegate/api/')) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const subPath = '/' + u.pathname.slice('/donegate/api/'.length);
      try {
        const handled = await handleRoute(req, res, subPath);
        if (!handled) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: '未知完结门接口: ' + subPath }));
        }
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err) }));
      }
    }
  });

  ctx.effect(() => () => { disposeRoute(); });
  if (ctx.logger && typeof ctx.logger.info === 'function') {
    ctx.logger.info('dsh-donegate mounted at /donegate/api/* (projectRoot=%s)', root);
  }
}
`;
}
