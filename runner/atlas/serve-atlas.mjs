// 零第三方依赖全景沙盘本地实时刷新服务（绑定 127.0.0.1，支持浏览器点「刷新」即时重扫全仓代码、支线与验收状态）
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../../skill/hash.mjs';
import { exportDashboardHtml } from '../core/dashboard.mjs';

const THIS_FILE = fileURLToPath(import.meta.url);

export function computeLivePort(projectRoot) {
  const hex = sha256(resolve(projectRoot)).slice(0, 4);
  return 41200 + (parseInt(hex, 16) % 7000);
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
}

export function startAtlasHttpServer(projectRoot, opts = {}) {
  const root = resolve(projectRoot);
  const targetPort = opts.port ?? computeLivePort(root);
  const idleMs = (opts.idleExitSec ?? 7200) * 1000;
  let idleTimer = null;

  const touchIdle = (srv) => {
    if (idleMs <= 0) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { try { srv.close(); } catch { /* 非致命降级，不影响主状态 */ } }, idleMs);
    if (idleTimer.unref) idleTimer.unref();
  };

  const server = createServer((req, res) => {
    touchIdle(server);
    setCors(res);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

    const url = (req.url || '/').split('?')[0];
    if (url === '/api/ping') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, pid: process.pid, root }));
      return;
    }

    if (url === '/api/shutdown' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
      setTimeout(() => { try { server.close(); } catch { /* 非致命降级，不影响主状态 */ } }, 30);
      return;
    }

    if (url === '/api/atlas' || url === '/api/atlas/refresh') {
      const outHtml = join(root, '.donegate', 'dashboard.html');
      const r = exportDashboardHtml(root, outHtml);
      if (!r.ok) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, reason: r.reason }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, refreshedAt: new Date().toISOString(), atlas: r.atlas }));
      return;
    }

    // Default GET / -> re-scan & return fresh single-file HTML
    const outHtml = join(root, '.donegate', 'dashboard.html');
    const r = exportDashboardHtml(root, outHtml);
    if (!r.ok) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('生成全景沙盘失败：' + r.reason);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(r.html);
  });

  return new Promise((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise);
    server.listen(targetPort, '127.0.0.1', () => {
      touchIdle(server);
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : targetPort;
      const dgDir = join(root, '.donegate');
      if (existsSync(dgDir)) {
        try {
          writeFileSync(join(dgDir, 'atlas-server.json'), JSON.stringify({
            pid: process.pid,
            port: actualPort,
            url: `http://127.0.0.1:${actualPort}/`,
            startedAt: new Date().toISOString()
          }, null, 2) + '\n', 'utf8');
        } catch { /* ignore */ }
      }
      resolvePromise({ server, port: actualPort, url: `http://127.0.0.1:${actualPort}/` });
    });
  });
}

export async function ensureBackgroundAtlasServer(projectRoot) {
  const root = resolve(projectRoot);
  const port = computeLivePort(root);
  const pingUrl = `http://127.0.0.1:${port}/api/ping`;

  const isUp = async () => {
    try {
      const r = await fetch(pingUrl, { signal: AbortSignal.timeout(250) });
      if (!r.ok) return false;
      const j = await r.json();
      return Boolean(j && j.ok);
    } catch { return false; }
  };

  if (await isUp()) return { ok: true, port, url: `http://127.0.0.1:${port}/`, reused: true };

  try {
    mkdirSync(join(root, '.donegate'), { recursive: true });
    const child = spawn(process.execPath, [THIS_FILE, '--root', root, '--port', String(port)], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 75));
      if (await isUp()) return { ok: true, port, url: `http://127.0.0.1:${port}/`, reused: false };
    }
  } catch { /* fallback to static file */ }
  return { ok: false, port, url: null };
}

if (process.argv[1] && resolve(process.argv[1]) === THIS_FILE) {
  const argv = process.argv.slice(2);
  const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const root = resolve(arg('--root', process.cwd()));
  const port = Number(arg('--port', computeLivePort(root)));
  if (argv.includes('--stop')) {
    fetch(`http://127.0.0.1:${port}/api/shutdown`, { method: 'POST', signal: AbortSignal.timeout(1000) })
      .catch(() => {})
      .finally(() => process.exit(0));
  } else {
    startAtlasHttpServer(root, { port }).then(({ url }) => {
      console.log(`全景沙盘实时同步服务已启动：${url}`);
    }).catch((e) => {
      console.error('启动实时服务失败：' + e.message);
      process.exit(1);
    });
  }
}
