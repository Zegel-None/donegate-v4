// Stage 7：本地控制面会话令牌与 Loopback Host 鉴权、环境变量清洗及自适应编排路由单测
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDoneGateWebRouteHandler } from '../runner/dsh/host-routes.mjs';
import {
  CONTROL_PLANE_AUTH_DENIED_CODE,
  CONTROL_PLANE_TOKEN_HEADER,
  hagCreateSessionToken,
  hagInjectSessionTokenHtml,
  hagIsLoopbackHost,
  hagSanitizeSubagentEnv
} from '../runner/dsh/host-auth-guard.mjs';

async function invokeRoute(handler, { method = 'GET', subPath = '/ping', headers = {}, body = null } = {}) {
  let status = 200;
  let respHeaders = {};
  let rawBody = '';
  const req = {
    method,
    url: `/donegate/api${subPath}`,
    headers,
    on(ev, cb) {
      if (ev === 'data' && body !== null) cb(Buffer.from(JSON.stringify(body)));
      if (ev === 'end') cb();
    },
    destroy() {}
  };
  const res = {
    writeHead(code, hdrs = {}) {
      status = code;
      respHeaders = hdrs;
    },
    end(chunk = '') {
      rawBody = String(chunk || '');
    }
  };
  await handler(req, res, subPath);
  const ct = String(respHeaders['Content-Type'] || '');
  return {
    status,
    headers: respHeaders,
    text: rawBody,
    json: ct.includes('application/json') && rawBody ? JSON.parse(rawBody) : null
  };
}

describe('stage7: control-plane host/token auth guard & env sanitization', () => {
  it('blocks non-loopback Host/Origin and requires X-DoneGate-Session-Token on mutating routes', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dg-stage7-auth-'));
    try {
      const handler = createDoneGateWebRouteHandler(tmp, { requireAuth: true });
      expect(typeof handler.sessionToken).toBe('string');
      expect(handler.sessionToken.length).toBe(64);
      expect(hagIsLoopbackHost('127.0.0.1:8080')).toBe(true);
      expect(hagIsLoopbackHost('localhost:3000')).toBe(true);
      expect(hagIsLoopbackHost('[::1]:8080')).toBe(true);
      expect(hagIsLoopbackHost('evil.example.com:8080')).toBe(false);

      const evilHost = await invokeRoute(handler, {
        method: 'GET',
        subPath: '/ping',
        headers: { host: 'evil.example.com:3000' }
      });
      expect(evilHost.status).toBe(403);
      expect(evilHost.json?.code).toBe(CONTROL_PLANE_AUTH_DENIED_CODE);

      const evilOrigin = await invokeRoute(handler, {
        method: 'GET',
        subPath: '/ping',
        headers: { host: '127.0.0.1:3000', origin: 'https://attacker.invalid' }
      });
      expect(evilOrigin.status).toBe(403);
      expect(evilOrigin.json?.code).toBe(CONTROL_PLANE_AUTH_DENIED_CODE);

      const okPing = await invokeRoute(handler, {
        method: 'GET',
        subPath: '/ping',
        headers: { host: '127.0.0.1:3000' }
      });
      expect(okPing.status).toBe(200);
      expect(okPing.json?.ok).toBe(true);

      const noTokPost = await invokeRoute(handler, {
        method: 'POST',
        subPath: '/state',
        headers: { host: '127.0.0.1:3000' },
        body: { theme: 'dark' }
      });
      expect(noTokPost.status).toBe(403);
      expect(noTokPost.json?.code).toBe(CONTROL_PLANE_AUTH_DENIED_CODE);

      const wrongTokPost = await invokeRoute(handler, {
        method: 'POST',
        subPath: '/state',
        headers: { host: '127.0.0.1:3000', [CONTROL_PLANE_TOKEN_HEADER]: '0'.repeat(64) },
        body: { theme: 'dark' }
      });
      expect(wrongTokPost.status).toBe(403);

      const validPost = await invokeRoute(handler, {
        method: 'POST',
        subPath: '/state',
        headers: { host: '127.0.0.1:3000', [CONTROL_PLANE_TOKEN_HEADER]: handler.sessionToken },
        body: { theme: 'dark' }
      });
      expect(validPost.status).toBe(200);
      expect(validPost.json?.ok).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('injects session token into HTML and strips sensitive token env vars for subagents', () => {
    const tok = hagCreateSessionToken();
    const html = hagInjectSessionTokenHtml('<html><head><title>DG</title></head><body></body></html>', tok);
    expect(html).toContain('name="donegate-session-token"');
    expect(html).toContain(tok);
    expect(html).toContain('X-DoneGate-Session-Token');

    const cleaned = hagSanitizeSubagentEnv({
      PATH: '/usr/bin',
      DONEGATE_SESSION_TOKEN: tok,
      DONEGATE_CONTROL_PLANE_TOKEN: 'secret',
      DSH_SESSION_TOKEN: 'secret2',
      X_DONEGATE_SESSION_TOKEN: 'secret3',
      NODE_ENV: 'test'
    });
    expect(cleaned.PATH).toBe('/usr/bin');
    expect(cleaned.NODE_ENV).toBe('test');
    expect(cleaned.DONEGATE_SESSION_TOKEN).toBeUndefined();
    expect(cleaned.DONEGATE_CONTROL_PLANE_TOKEN).toBeUndefined();
    expect(cleaned.DSH_SESSION_TOKEN).toBeUndefined();
    expect(cleaned.X_DONEGATE_SESSION_TOKEN).toBeUndefined();
  });
});
