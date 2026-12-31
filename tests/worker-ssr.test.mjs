import { afterEach, describe, expect, it } from 'vite-plus/test';
import worker from '../worker/src/index.ts';
import { createTestWorkerEnv } from './helpers/worker-env.mjs';
import {
  buildInitialCatalogData,
  renderBodyAndMeta,
  renderRoute,
} from '../src/server/entry-server.js';

const BASE = 'http://localhost:8787';
const SHELL_HTML = [
  '<!doctype html><html><head><meta charset="utf-8" />',
  '<title>默认标题</title>',
  '<meta name="description" content="默认描述" />',
  '<meta name="robots" content="index, follow" />',
  '</head><body><div id="app"></div></body></html>',
].join('');

describe('SSR renderer (entry-server)', () => {
  it('renders home page with full body HTML, initial state and head meta', async () => {
    const catalog = buildInitialCatalogData();
    const result = await renderRoute({
      url: 'https://metro.example.test/',
      template: SHELL_HTML,
      catalog,
      siteUrl: 'https://metro.example.test',
    });

    expect(result.meta.title).toContain('广州/佛山地铁报站模拟器');
    expect(result.html).toContain('id="hero-heading"');
    expect(result.html).toContain('window.__INITIAL_DATA__=');
    expect(result.html).toContain('<link rel="canonical" href="https://metro.example.test/" />');
    expect(result.html).toContain(
      '<meta name="robots" content="index, follow, max-image-preview:large" />',
    );
  });

  it('renders a dynamic admin-created line path from request-level catalog', async () => {
    const catalog = buildInitialCatalogData();
    catalog.lines.push({
      id: 'line-custom',
      category: 'metro',
      num: '99',
      unit: '号线',
      nameZh: '动态九十九号线',
      nameEn: 'Line 99',
      color: '#334455',
      textColor: '#FFFFFF',
      path: '/metro/line-custom',
      to: '/metro/line-custom',
      status: 'live',
      enabled: true,
    });
    catalog.directions['line-custom'] = [
      {
        id: 'dir-custom-1',
        lineId: 'line-custom',
        titleCn: '动态方向测试总站',
        titleEn: 'Custom Direction',
        styleType: 'metro',
        enabled: true,
      },
    ];

    const result = await renderRoute({
      url: 'https://metro.example.test/metro/line-custom',
      template: SHELL_HTML,
      catalog,
      siteUrl: 'https://metro.example.test',
    });
    expect(result.meta.title).toBe('动态九十九号线 - 广州/佛山地铁报站模拟器');
    expect(result.html).toContain('动态方向测试总站');
    expect(result.html).not.toContain('<div id="app"></div>');
  });

  it('injects prefetched station items safely and escapes script breakouts', async () => {
    const result = await renderRoute({
      url: 'https://metro.example.test/stations/metro?direction=dir-custom-x',
      template: SHELL_HTML,
      catalog: buildInitialCatalogData(),
      siteUrl: 'https://metro.example.test',
      stationsData: {
        directionId: 'dir-custom-x',
        direction: { id: 'dir-custom-x', styleType: 'metro' },
        items: [
          {
            id: 'st-1',
            title: '安全测试</script><script>alert(1)</script>',
            subtitle: 'Safe Station',
            destination: ['Safe Station'],
            src: '/api/public/audio/token123',
          },
        ],
      },
    });

    expect(result.html).toContain('class="station-card"');
    expect(result.html).toContain('Safe Station');
    expect(result.html).not.toContain('</script><script>alert(1)</script>');
    expect(result.html).toContain('\\u003c/script>');
  });

  it('isolates catalog data across concurrent renders and flags legacy redirects', async () => {
    const makeCatalog = (name, path) => {
      const data = buildInitialCatalogData();
      data.lines.push({
        id: path,
        category: 'metro',
        nameZh: name,
        color: '#111111',
        textColor: '#FFFFFF',
        path,
        to: path,
        status: 'live',
      });
      return data;
    };

    const [a, b] = await Promise.all([
      renderBodyAndMeta({
        url: 'https://metro.example.test/metro/iso-a',
        catalog: makeCatalog('隔离线路甲', '/metro/iso-a'),
      }),
      renderBodyAndMeta({
        url: 'https://metro.example.test/metro/iso-b',
        catalog: makeCatalog('隔离线路乙', '/metro/iso-b'),
      }),
    ]);

    expect(a.meta.title).toBe('隔离线路甲 - 广州/佛山地铁报站模拟器');
    expect(b.meta.title).toBe('隔离线路乙 - 广州/佛山地铁报站模拟器');

    const redirected = await renderBodyAndMeta({
      url: 'https://metro.example.test/metro/3/b4',
      catalog: buildInitialCatalogData(),
    });
    expect(redirected.redirectedTo).toBe('/metro/3');
  });
});

describe('Worker HTML rendering routing (SSG / SSR / admin)', () => {
  let testEnv;

  afterEach(async () => {
    if (testEnv) await testEnv.dispose();
  });

  const callWorker = (path, init = {}) =>
    worker.fetch(new Request(`${BASE}${path}`, init), testEnv.env, testEnv.ctx);

  const setupHtmlAssets = async ({ prerenderMap = {} } = {}) => {
    testEnv = await createTestWorkerEnv();
    testEnv.env.ASSETS = {
      fetch: async (req) => {
        const p = new URL(req.url).pathname;
        if (p === '/_prerendered.json') {
          return new Response(JSON.stringify({ pages: prerenderMap }), {
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(SHELL_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      },
    };
  };

  it('serves build-time prerendered fragments without running per-request Vue SSR', async () => {
    const catalog = buildInitialCatalogData();
    const rendered = await renderBodyAndMeta({
      url: `${BASE}/metro/1`,
      catalog,
      siteUrl: 'https://metro.example.test',
    });
    await setupHtmlAssets({
      prerenderMap: { '/metro/1': { ...rendered, meta: rendered.meta } },
    });

    const res = await callWorker('/metro/1');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-render-mode')).toBe('ssg');
    const html = await res.text();
    expect(html).toContain('1号线');
    expect(html).not.toContain('<div id="app"></div>');
  });

  it('renders admin-created lines via runtime SSR from D1 and protects station SSR caching', async () => {
    await setupHtmlAssets();
    const loginRes = await callWorker('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'test-admin-password' }),
    });
    const { token } = await loginRes.json();
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    const lineRes = await callWorker('/api/admin/lines', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        id: 'line-ssr-77',
        category: 'metro',
        num: '77',
        nameZh: '实时补渲七十七号线',
        color: '#445566',
        textColor: '#FFFFFF',
        status: 'live',
        path: '/metro/ssr-77',
      }),
    });
    expect(lineRes.status).toBe(201);

    const dirRes = await callWorker('/api/admin/directions', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        id: 'dir-ssr-77',
        lineId: 'line-ssr-77',
        titleCn: '实时补渲方向',
        styleType: 'metro',
        enabled: true,
      }),
    });
    expect(dirRes.status).toBe(201);

    const batchRes = await callWorker('/api/admin/directions/dir-ssr-77/stations/batch', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        items: [
          {
            title: '补渲车站一站',
            subtitle: 'SSR One',
            destination: ['SSR One'],
            audioUrl: 'https://example.com/raw-secret-audio.mp3',
            arrivedAudioUrl: '',
          },
        ],
      }),
    });
    expect(batchRes.status).toBe(200);

    const linePage = await callWorker('/metro/ssr-77');
    expect(linePage.status).toBe(200);
    expect(linePage.headers.get('x-render-mode')).toBe('ssr');
    expect(linePage.headers.get('cache-control')).toContain('must-revalidate');
    const lineHtml = await linePage.text();
    expect(lineHtml).toContain('实时补渲方向');
    expect(lineHtml).toContain('<title>实时补渲七十七号线 - 广州/佛山地铁报站模拟器</title>');

    const stationPage = await callWorker('/stations/metro?direction=dir-ssr-77');
    expect(stationPage.headers.get('x-render-mode')).toBe('ssr');
    expect(stationPage.headers.get('cache-control')).toContain('no-store');
    const stationHtml = await stationPage.text();
    expect(stationHtml).toContain('补渲车站一站');
    expect(stationHtml).toContain('/api/public/audio/');
    expect(stationHtml).not.toContain('https://example.com/raw-secret-audio.mp3');

    const adminPage = await callWorker('/admin');
    expect(adminPage.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(adminPage.headers.get('x-render-mode')).toBeNull();
    const adminHtml = await adminPage.text();
    expect(adminHtml).toContain('content="noindex, nofollow"');
    expect(adminHtml).toContain('<div id="app"></div>');

    const adminSubPage = await callWorker('/admin/lines');
    expect(adminSubPage.status).toBe(200);
    expect(adminSubPage.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(adminSubPage.headers.get('x-render-mode')).toBeNull();
    const adminSubHtml = await adminSubPage.text();
    expect(adminSubHtml).toContain('content="noindex, nofollow"');
    expect(adminSubHtml).toContain('<div id="app"></div>');
  });
});
