import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { RouterView } from 'vue-router';
import { describe, expect, it } from 'vite-plus/test';
import App from '../src/App.vue';
import router from '../src/router/index.js';
import { ROUTE_MANIFEST } from '../src/router/route-manifest.js';

describe('all page routes render without runtime errors', () => {
  for (const item of ROUTE_MANIFEST) {
    it(`renders ${item.path}`, async () => {
      await router.push(item.path);
      await router.isReady();
      const app = createSSRApp({
        render: () => h(RouterView),
      });
      app.use(router);
      const html = await renderToString(app);
      expect(typeof html).toBe('string');
    });
  }

  it('renders the shared web header and page header on inner pages', async () => {
    await router.push('/metro/1');
    await router.isReady();
    const app = createSSRApp(App);
    app.use(router);
    const html = await renderToString(app);

    expect(html).toContain('class="site-header"');
    expect(html).not.toContain('href="/stations/');
    expect(html).not.toContain('站点列表');
    expect(html).toContain('class="page-header"');
    expect(html).toContain('id="page-heading"');
    expect(html).toContain('1号线');
    expect(html).toContain('Line 1');
  });

  it('does not render the page header block on the home page', async () => {
    await router.push('/');
    await router.isReady();
    const app = createSSRApp(App);
    app.use(router);
    const html = await renderToString(app);

    expect(html).toContain('class="site-header"');
    expect(html).not.toContain('class="page-header"');
  });

  it('renders unknown custom line path via dynamic line-detail page', async () => {
    await router.push('/metro/brand-new-line');
    await router.isReady();
    const app = createSSRApp(App);
    app.use(router);
    const html = await renderToString(app);
    expect(typeof html).toBe('string');
    expect(html.length).toBeGreaterThan(0);
  });

  it('renders admin login page without public header on /admin', async () => {
    await router.push('/admin');
    await router.isReady();
    const app = createSSRApp(App);
    app.use(router);
    const html = await renderToString(app);

    expect(html).toContain('后台管理');
    expect(html).toContain('登录后台');
    expect(html).not.toContain('class="site-header"');
  });
});
