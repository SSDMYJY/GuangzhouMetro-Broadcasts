import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import worker from '../worker/src/index.ts';
import { resetLoginRateLimit } from '../worker/src/auth.ts';
import { createTestWorkerEnv } from './helpers/worker-env.mjs';

const BASE = 'http://localhost:8787';

describe('Worker admin authentication and security', () => {
  let testEnv;

  beforeEach(async () => {
    testEnv = undefined;
    testEnv = await createTestWorkerEnv({ adminPassword: 'secret-pass-123' });
    resetLoginRateLimit('1.2.3.4');
    resetLoginRateLimit('local');
  });

  afterEach(async () => {
    if (testEnv) await testEnv.dispose();
  });

  const login = (password, ip = '1.2.3.4') =>
    worker.fetch(
      new Request(`${BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: JSON.stringify({ password }),
      }),
      testEnv.env,
      testEnv.ctx,
    );

  it('rejects wrong passwords with 401 and issues a session token for correct password', async () => {
    const badRes = await login('wrong-pass');
    expect(badRes.status).toBe(401);
    const badBody = await badRes.json();
    expect(badBody.error).toBe('管理密码不正确');
    expect(badBody.token).toBeUndefined();

    const okRes = await login('secret-pass-123');
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.token).toMatch(/^[a-f0-9]{64}$/);
    expect(okBody.expiresAt).toBeGreaterThan(Date.now());

    const catalogRes = await worker.fetch(
      new Request(`${BASE}/api/admin/catalog`, {
        headers: { Authorization: `Bearer ${okBody.token}` },
      }),
      testEnv.env,
      testEnv.ctx,
    );
    expect(catalogRes.status).toBe(200);
    const catalog = await catalogRes.json();
    expect(catalog.lines).toEqual([]);
    expect(catalog.summary).toEqual({ lines: 0, directions: 0, stations: 0, sites: 0 });
  });

  it('rejects requests without token, forged token or after logout', async () => {
    const unauth = await worker.fetch(
      new Request(`${BASE}/api/admin/catalog`),
      testEnv.env,
      testEnv.ctx,
    );
    expect(unauth.status).toBe(401);

    const forged = await worker.fetch(
      new Request(`${BASE}/api/admin/catalog`, {
        headers: { Authorization: `Bearer ${'0'.repeat(64)}` },
      }),
      testEnv.env,
      testEnv.ctx,
    );
    expect(forged.status).toBe(401);

    const token = (await (await login('secret-pass-123')).json()).token;
    const logoutRes = await worker.fetch(
      new Request(`${BASE}/api/admin/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }),
      testEnv.env,
      testEnv.ctx,
    );
    expect(logoutRes.status).toBe(200);

    const afterLogout = await worker.fetch(
      new Request(`${BASE}/api/admin/catalog`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      testEnv.env,
      testEnv.ctx,
    );
    expect(afterLogout.status).toBe(401);
  });

  it('rate limits repeated failed login attempts by IP', async () => {
    for (let i = 0; i < 10; i += 1) {
      const res = await login('bad', '5.6.7.8');
      expect(res.status).toBe(401);
    }
    const blocked = await login('secret-pass-123', '5.6.7.8');
    expect(blocked.status).toBe(429);
    resetLoginRateLimit('5.6.7.8');
  });

  it('blocks cross-origin admin requests and returns 503 when password secret is unset', async () => {
    const evilOrigin = await worker.fetch(
      new Request(`${BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example.com' },
        body: JSON.stringify({ password: 'secret-pass-123' }),
      }),
      testEnv.env,
      testEnv.ctx,
    );
    expect(evilOrigin.status).toBe(403);

    const noSecret = await createTestWorkerEnv({ adminPassword: '' });
    try {
      const res = await worker.fetch(
        new Request(`${BASE}/api/admin/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: 'anything' }),
        }),
        noSecret.env,
        noSecret.ctx,
      );
      expect(res.status).toBe(503);
    } finally {
      await noSecret.dispose();
    }
  });
});
