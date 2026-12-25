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
  '/stations/metro',
  '/stations/intercity',
  '/stations/suburban',
];

describe('routes and SEO files', () => {
  it('uses clean web URLs for all 18 routes', () => {
    expect(ROUTE_MANIFEST).toHaveLength(18);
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
    expect(router.currentRoute.value.path).toBe('/stations/metro');
    expect(router.currentRoute.value.query).toEqual({ line: '1', towards: 'gzers' });
  });

  it('emits sitemap, robots, llms and redirects containing every route', () => {
    const emitted = {};
    const plugin = seoFilesPlugin('https://example.test');
    plugin.generateBundle.call({
      emitFile: (file) => {
        emitted[file.fileName] = file.source;
      },
    });

    expect(emitted['sitemap.xml'].match(/<loc>/g)).toHaveLength(18);
    for (const path of EXPECTED_PATHS) {
      const url = `https://example.test${path}`;
      expect(emitted['sitemap.xml']).toContain(`<loc>${url}</loc>`);
      expect(emitted['llms.txt']).toContain(url);
      if (path !== '/') {
        expect(emitted['_redirects']).toContain(`${path} /index.html 200`);
      }
    }
    expect(emitted['robots.txt']).toContain('Sitemap: https://example.test/sitemap.xml');

    const swa = JSON.parse(
      fs.readFileSync(new URL('../public/staticwebapp.config.json', import.meta.url), 'utf8'),
    );
    expect(swa.navigationFallback.rewrite).toBe('/index.html');
    expect(swa.navigationFallback.exclude).toContain('/assets/*');
    expect(swa.navigationFallback.exclude).toContain('/static/*');
  });
});
