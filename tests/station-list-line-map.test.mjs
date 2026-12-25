import { renderToString } from 'vue/server-renderer';
import { createSSRApp, h } from 'vue';
import { describe, expect, it } from 'vite-plus/test';

import StationLineMap from '../src/components/StationLineMap.vue';

const renderLineMap = async (stations) => {
  const app = createSSRApp({
    render: () => h(StationLineMap, { stations }),
  });
  return renderToString(app);
};

describe('StationLineMap', () => {
  it('renders a horizontal line map with only the first station active', async () => {
    const html = await renderLineMap([
      { title: '机场北', subtitle: 'Airport North', src: 'north.mp3' },
      { title: '白云机场南', subtitle: 'Airport South', src: 'south.mp3' },
    ]);

    expect(html).toMatch(/class="line-map"/);
    expect(html).toContain('机场北');
    expect(html).toContain('Airport North');
    expect(html).toContain('白云机场南');
    expect(html).toContain('Airport South');
    expect(html.match(/line-map__station--active/g) ?? []).toHaveLength(1);
    expect(html.match(/line-map__connector/g) ?? []).toHaveLength(1);
    expect(html.indexOf('机场北')).toBeLessThan(html.indexOf('白云机场南'));
  });

  it('does not render an empty line-map container before station data loads', async () => {
    const html = await renderLineMap([]);
    expect(html).not.toMatch(/class="line-map"/);
  });
});
