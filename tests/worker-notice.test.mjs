import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import worker from '../worker/src/index.ts';
import { createTestWorkerEnv } from './helpers/worker-env.mjs';
import { buildInitialCatalogData, renderRoute } from '../src/server/entry-server.js';

const BASE = 'http://localhost:8787';
const SHELL_HTML = [
  '<!doctype html><html><head><meta charset="utf-8" />',
  '<title>默认标题</title>',
  '<meta name="description" content="默认描述" />',
  '<meta name="robots" content="index, follow" />',
  '</head><body><div id="app"></div></body></html>',
].join('');

const makeRequest = (path, { method = 'GET', token, body } = {}) =>
  new Request(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

const callWorker = (testEnv, path, options) =>
  worker.fetch(makeRequest(path, options), testEnv.env, testEnv.ctx);

describe('home notice settings', () => {
  let testEnv;
  let token;

  beforeEach(async () => {
    testEnv = await createTestWorkerEnv();
    const loginRes = await callWorker(testEnv, '/api/admin/login', {
      method: 'POST',
      body: { password: 'test-admin-password' },
    });
    token = (await loginRes.json()).token;
  });

  afterEach(async () => {
    await testEnv.dispose();
  });

  it('exposes a default notice in public catalog and protects admin endpoints', async () => {
    const catalogRes = await callWorker(testEnv, '/api/public/catalog');
    expect(catalogRes.status).toBe(200);
    const catalog = await catalogRes.json();
    expect(catalog.notice).toMatchObject({ content: '', enabled: true });

    const unauthorized = await callWorker(testEnv, '/api/admin/notice');
    expect(unauthorized.status).toBe(401);

    const adminRes = await callWorker(testEnv, '/api/admin/notice', { token });
    expect(adminRes.status).toBe(200);
    expect(adminRes.headers.get('cache-control')).toBe('no-store');
    expect(adminRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect((await adminRes.json()).notice).toMatchObject({ content: '', enabled: true });
  });

  it('saves notice content and visibility, bumps catalog version and serves it publicly', async () => {
    const before = await (await callWorker(testEnv, '/api/public/catalog')).json();

    const saveRes = await callWorker(testEnv, '/api/admin/notice', {
      method: 'PUT',
      token,
      body: { content: '  新版公告：请留意末班车时间  ', enabled: true },
    });
    expect(saveRes.status).toBe(200);
    expect(saveRes.headers.get('cache-control')).toBe('no-store');
    const saved = (await saveRes.json()).notice;
    expect(saved.content).toBe('新版公告：请留意末班车时间');
    expect(saved.enabled).toBe(true);
    expect(saved.updatedAt).toBeTruthy();

    const after = await (await callWorker(testEnv, '/api/public/catalog')).json();
    expect(after.notice.content).toBe('新版公告：请留意末班车时间');
    expect(after.notice.enabled).toBe(true);
    expect(after.version).toBeGreaterThan(before.version);

    const hideRes = await callWorker(testEnv, '/api/admin/notice', {
      method: 'PUT',
      token,
      body: { content: saved.content, enabled: false },
    });
    expect(hideRes.status).toBe(200);
    expect((await hideRes.json()).notice.enabled).toBe(false);

    const hiddenCatalog = await (await callWorker(testEnv, '/api/public/catalog')).json();
    expect(hiddenCatalog.notice.enabled).toBe(false);

    const adminGet = await callWorker(testEnv, '/api/admin/notice', { token });
    expect(await adminGet.json()).toMatchObject({
      notice: { content: saved.content, enabled: false },
    });
  });

  it('rejects invalid notice payloads', async () => {
    const tooLong = await callWorker(testEnv, '/api/admin/notice', {
      method: 'PUT',
      token,
      body: { content: '长'.repeat(201), enabled: true },
    });
    expect(tooLong.status).toBe(400);

    const badType = await callWorker(testEnv, '/api/admin/notice', {
      method: 'PUT',
      token,
      body: { content: ['数组'], enabled: true },
    });
    expect(badType.status).toBe(400);

    const badBody = await callWorker(testEnv, '/api/admin/notice', {
      method: 'PUT',
      token,
      body: [],
    });
    expect(badBody.status).toBe(400);
  });

  it('renders the configured notice on the home page and omits it when disabled', async () => {
    const catalog = buildInitialCatalogData();
    catalog.notice = { content: '后台自定义公告', enabled: true, updatedAt: '' };
    const visible = await renderRoute({
      url: 'https://metro.example.test/',
      template: SHELL_HTML,
      catalog,
      siteUrl: 'https://metro.example.test',
    });
    expect(visible.html).toContain('后台自定义公告');
    expect(visible.html).toContain('class="notice-bar"');

    const hiddenCatalog = buildInitialCatalogData();
    hiddenCatalog.notice = { content: '后台自定义公告', enabled: false, updatedAt: '' };
    const hidden = await renderRoute({
      url: 'https://metro.example.test/',
      template: SHELL_HTML,
      catalog: hiddenCatalog,
      siteUrl: 'https://metro.example.test',
    });
    expect(hidden.html).not.toContain('class="notice-bar"');
    expect(hidden.html).toContain('"enabled":false');
  });
});
