import fs from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import router, { routes } from '../src/router/index.js';
import { LEGACY_ROUTE_REDIRECTS, ROUTE_MANIFEST } from '../src/router/route-manifest.js';
import { seoFilesPlugin } from '../vite.config.ts';

const EXPECTED_PATHS = [
  '/',
  '/metro/1',
  '/metro/2',
  '/metro/3',
  '/metro/3/b4',
  '/metro/3/b4/airport-north-haibang',
  '/metro/4',
  '/metro/5',
  '/metro/6',
  '/metro/10',
  '/metro/12',
  '/metro/22',
  '/intercity/guangzhou-zhaoqing',
  '/intercity/guangzhou-zhaoqing/xiaojinkou-zhaoqing',
  '/intercity/guangzhou-zhaoqing/xiaojinkou-zhaoqing/express',
];

describe('routes and SEO configuration', () => {
  it('keeps all 15 line and home clean URLs mapped (via page or redirect)', () => {
    expect(ROUTE_MANIFEST).toHaveLength(15);
    expect(ROUTE_MANIFEST.map((route) => route.path).sort()).toEqual([...EXPECTED_PATHS].sort());
    expect(ROUTE_MANIFEST.every((route) => !route.path.startsWith('/pages/'))).toBe(true);
  });

  it('redirects legacy /pages URLs and keeps their query parameters', async () => {
    const routePaths = new Set(routes.map((item) => item.path));
    const manifestPaths = new Set(ROUTE_MANIFEST.map((item) => item.path));

    for (const [legacyPath, targetPath] of Object.entries(LEGACY_ROUTE_REDIRECTS)) {
      expect(routePaths.has(legacyPath)).toBe(true);
      expect(manifestPaths.has(targetPath)).toBe(true);
    }

    await router.push('/pages/station-list?line=1&towards=gzers');
    await router.isReady();
    expect(router.currentRoute.value.path).toBe('/');
    expect(router.currentRoute.value.query).toEqual({ line: '1', towards: 'gzers' });
  });

  it('redirects removed /stations routes back to home', async () => {
    for (const path of ['/stations/metro', '/stations/intercity', '/stations/suburban']) {
      await router.push(`${path}?direction=dir-3b4-apn2hb`);
      expect(router.currentRoute.value.path).toBe('/');
      expect(router.currentRoute.value.query).toEqual({});
    }
  });

  it('maps legacy nested paths to new direction-based URLs', async () => {
    await router.push('/metro/3/b4');
    expect(router.currentRoute.value.path).toBe('/metro/3');

    await router.push('/metro/3/b4/airport-north-haibang?foo=bar');
    expect(router.currentRoute.value.path).toBe('/metro/3');
    expect(router.currentRoute.value.query).toEqual({
      foo: 'bar',
    });

    await router.push('/intercity/guangzhou-zhaoqing/xiaojinkou-zhaoqing/express');
    expect(router.currentRoute.value.path).toBe('/intercity/guangzhou-zhaoqing');
  });

  it('resolves dynamic metro/intercity paths and registers /admin with noindex', async () => {
    const dynamicRoute = router.resolve('/metro/brand-new-line');
    expect(dynamicRoute.matched.length).toBeGreaterThan(0);
    expect(dynamicRoute.meta.dynamicLine).toBe(true);

    const adminRoute = router.resolve('/admin');
    expect(adminRoute.meta.noindex).toBe(true);
    expect(adminRoute.meta.hidePublicHeader).toBe(true);
  });

  it('emits static _headers only and OG tags, leaving SEO files to the Worker', () => {
    const emitted = {};
    const plugin = seoFilesPlugin('https://example.test');
    plugin.generateBundle.call({
      emitFile: (file) => {
        emitted[file.fileName] = file.source;
      },
    });

    expect(Object.keys(emitted)).toEqual(['_headers']);
    expect(emitted._headers).toContain('/index.html');
    expect(emitted._headers).not.toContain('_redirects');

    const tags = plugin.transformIndexHtml.handler('<head></head>');
    expect(tags.map((tag) => tag.attrs.content)).toContain('https://example.test');

    const wranglerToml = fs.readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
    expect(wranglerToml).toContain('[assets]');
    expect(wranglerToml).toContain('not_found_handling = "single-page-application"');
    expect(wranglerToml).toContain('run_worker_first = true');
  });
});
