import { renderToString } from 'vue/server-renderer';
import { createSSRApp, h } from 'vue';
import { describe, expect, it } from 'vite-plus/test';
import router from '../src/router/index.js';
import StationLineMap from '../src/components/StationLineMap.vue';

const renderLineMap = async (stations, props = {}) => {
  await router.push('/');
  await router.isReady();
  const app = createSSRApp({
    render: () => h(StationLineMap, { stations, ...props }),
  });
  app.use(router);
  return renderToString(app);
};

describe('StationLineMap', () => {
  it('renders stacked transfer line badges above the rail and station labels below it', async () => {
    const html = await renderLineMap(
      [
        { title: '站一', subtitle: 'Station One', stationNo: 1 },
        {
          title: '换乘站',
          subtitle: 'Transfer',
          stationNo: 3,
          transferLines: [
            {
              id: 'line-8',
              num: '8',
              unit: '号线',
              nameZh: '8号线',
              nameEn: 'Line 8',
              color: '#008080',
              textColor: '#FFFFFF',
              sortOrder: 8,
              status: 'upcoming',
            },
            {
              id: 'line-11',
              num: '11',
              unit: '号线',
              nameZh: '11号线',
              nameEn: 'Line 11',
              color: '#F3D03E',
              textColor: '#000000',
              sortOrder: 11,
              status: 'upcoming',
            },
          ],
        },
        { title: '站二十二', subtitle: 'Station 22', stationNo: 22 },
      ],
      { lineNum: '13', lineColor: '#8A8D08' },
    );

    expect(html).toMatch(/class="line-map"/);
    expect(html).toContain('--line-map-color:#8A8D08');
    expect(html).toContain('data-code="13-01"');
    expect(html).toContain('data-code="13-03"');
    expect(html).toContain('data-code="13-22"');
    expect(html).toContain('>13</span>');
    expect(html).toContain('>01</span>');
    expect(html).not.toContain('line-map__dot');
    expect(html).not.toContain('line-map__transfer-bar');

    expect(html).toContain('line-map__transfer-badges');
    expect(html).toContain('line-tile');
    expect(html).not.toContain('line-tile--disabled');
    expect(html).toContain('background-color:#F3D03E');
    expect(html).toContain('background-color:#008080');
    expect(html).toContain('>Line 11</span>');
    expect(html).toContain('>Line 8</span>');

    // 高 sortOrder 的线路牌叠在上方
    expect(html.indexOf('>Line 11</span>')).toBeLessThan(html.indexOf('>Line 8</span>'));
    // 竖向连接线颜色来自换乘线路
    expect(html).toContain('line-map__stem');
    expect(html).toContain('background-color:#F3D03E');
    // 换乘牌在轨道上方，站名中/英文在轨道下方
    expect(html.indexOf('line-map__transfer-badges')).toBeLessThan(
      html.indexOf('class="line-map__rail"'),
    );
    expect(html.indexOf('class="line-map__rail"')).toBeLessThan(
      html.indexOf('class="line-map__labels-row"'),
    );
    expect(html.indexOf('站一')).toBeLessThan(html.indexOf('换乘站'));
    expect(html.indexOf('换乘站')).toBeLessThan(html.indexOf('站二十二'));
    // 英文副标题必须随 codeNodes 正常渲染，位于中文站名之后
    expect(html).toContain('>Station One</span>');
    expect(html).toContain('>Transfer</span>');
    expect(html).toContain('>Station 22</span>');
    expect(html.indexOf('站一')).toBeLessThan(html.indexOf('>Station One</span>'));
  });

  it('keeps color stems as fallback when only transferColors are provided', async () => {
    const html = await renderLineMap(
      [{ title: '换乘站', subtitle: 'Transfer', stationNo: 2, transferColors: ['#D00', '#0A8'] }],
      { lineNum: '1' },
    );

    expect(html).not.toContain('line-map__transfer-badges');
    expect(html).toContain('line-map__stem');
    expect(html).toContain('background-color:#D00');
    expect(html).toContain('background-color:#0A8');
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
