import { renderToString } from 'vue/server-renderer';
import { createSSRApp, h } from 'vue';
import { describe, expect, it } from 'vite-plus/test';

import StationLineMap from '../src/components/StationLineMap.vue';

const renderLineMap = async (stations, props = {}) => {
  const app = createSSRApp({
    render: () => h(StationLineMap, { stations, ...props }),
  });
  return renderToString(app);
};

describe('StationLineMap', () => {
  it('renders capsule station codes and connectors with line color and transfer ticks', async () => {
    const html = await renderLineMap(
      [
        { title: '站一', subtitle: 'Station One', stationNo: 1 },
        { title: '换乘站', subtitle: 'Transfer', stationNo: 3, transferColors: ['#D00', '#0A8'] },
        { title: '站二十二', subtitle: 'Station 22', stationNo: 22 },
      ],
      { lineNum: '11', lineColor: '#8A8D08' },
    );

    expect(html).toMatch(/class="line-map"/);
    expect(html).toContain('--line-map-color:#8A8D08');
    expect(html).toContain('data-code="11-01"');
    expect(html).toContain('data-code="11-03"');
    expect(html).toContain('data-code="11-22"');
    expect(html).toContain('>11</span>');
    expect(html).toContain('>01</span>');
    expect(html).not.toContain('line-map__dot');
    expect(html).not.toContain('line-map__station--active');
    expect(html).toContain('line-map__transfer-bar');
    expect(html).toContain('background-color:#D00');
    expect(html).toContain('background-color:#0A8');
    expect(html.indexOf('站一')).toBeLessThan(html.indexOf('换乘站'));
    expect(html.indexOf('换乘站')).toBeLessThan(html.indexOf('站二十二'));
  });

  it('falls back to sequential order when legacy items have no stationNo', async () => {
    const html = await renderLineMap(
      [
        { title: '机场北', subtitle: 'Airport North', src: 'north.mp3' },
        { title: '白云机场南', subtitle: 'Airport South', src: 'south.mp3' },
      ],
      { lineNum: '3' },
    );

    expect(html).toContain('data-code="3-01"');
    expect(html).toContain('data-code="3-02"');
  });

  it('does not render an empty line-map container before station data loads', async () => {
    const html = await renderLineMap([], { lineNum: '1' });
    expect(html).not.toMatch(/class="line-map"/);
  });
});
