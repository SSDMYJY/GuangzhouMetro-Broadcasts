import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { describe, expect, it } from 'vite-plus/test';
import SitesPanel from '../src/pages/admin/panels/SitesPanel.vue';

describe('admin SitesPanel offline render', () => {
  it('renders the site management toolbar, empty state and SVG icon without runtime errors', async () => {
    const app = createSSRApp(SitesPanel, {
      catalog: { lines: [{ id: 'line-1', nameZh: '1号线' }], directions: [] },
    });
    const html = await renderToString(app);

    expect(html).toContain('新增站点');
    expect(html).toContain('补建未关联条目');
    expect(html).toContain('全部途经线路');
    expect(html).toContain('编号管理');
    expect(html).toContain('1号线');
    expect(html).toContain('<svg');
    expect(html).not.toContain('⏳');
  });
});
