import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { RouterView } from 'vue-router';
import { describe, expect, it } from 'vite-plus/test';
import router from '../src/router/index.js';
import { ROUTE_MANIFEST } from '../src/router/route-manifest.js';
import { ALL_LINES, LIVE_LINES, LINE_CATEGORIES, UPCOMING_LINES } from '../src/data/home-lines.js';

describe('home line catalog', () => {
  it('covers the original 24 home tiles with unique ids', () => {
    expect(ALL_LINES).toHaveLength(24);
    expect(new Set(ALL_LINES.map((line) => line.id)).size).toBe(24);
    expect(LIVE_LINES).toHaveLength(8);
    expect(UPCOMING_LINES).toHaveLength(16);
    expect(LIVE_LINES.filter((line) => line.category === LINE_CATEGORIES.METRO)).toHaveLength(7);
    expect(LIVE_LINES.filter((line) => line.category === LINE_CATEGORIES.INTERCITY)).toHaveLength(
      1,
    );
  });

  it('points every live line to a registered route with emblem metadata', () => {
    const paths = new Set(ROUTE_MANIFEST.map((route) => route.path));
    for (const line of LIVE_LINES) {
      expect(paths.has(line.to)).toBe(true);
      expect(line.color).toBeTruthy();
      expect(line.textColor).toBeTruthy();
      expect(line.nameZh).toBeTruthy();
      expect(line.nameEn).toBeTruthy();
    }
  });

  it('keeps upcoming lines non-clickable', () => {
    for (const line of UPCOMING_LINES) {
      expect(line.to).toBeUndefined();
    }
  });
});

describe('homepage layout', () => {
  it('renders the hero, filterable line grid and contribute block', async () => {
    await router.push('/');
    await router.isReady();
    const app = createSSRApp({ render: () => h(RouterView) });
    app.use(router);
    const html = await renderToString(app);

    expect(html).toContain('<h1 id="hero-heading"');
    expect(html).toContain('id="lines"');
    expect(html).toContain('id="contribute"');
    expect(html).toContain('/static/images/Guangzhou_Metro_logo.svg');
    expect(html).toContain('href="/metro/3/b4"');
    expect(html).toContain('href="/intercity/guangzhou-zhaoqing"');
    expect(html).toMatch(/已上线 <strong[^>]*>8<\/strong> 条/);
    expect(html.match(/class="line-tile(?:\s|")/g) ?? []).toHaveLength(24);
    expect(html.match(/<a[^>]+class="line-tile(?:\s|")/g) ?? []).toHaveLength(8);
    expect(html.match(/line-tile--disabled/g) ?? []).toHaveLength(16);
    expect(html).toContain('号线');
    expect(html).toContain('Line 1');
    expect(html).toContain('广佛线');
    expect(html).toContain('Guangfo Line');
    expect(html).toContain('APM');
    expect(html).toContain('广肇城际');
    expect(html).not.toContain('upcoming-chip');
    expect(html).not.toContain('class="line disable"');
  });
});
