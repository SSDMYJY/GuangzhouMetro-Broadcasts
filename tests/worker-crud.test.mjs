import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import worker from '../worker/src/index.ts';
import { createTestWorkerEnv } from './helpers/worker-env.mjs';

const BASE = 'http://localhost:8787';

const makeRequest = (path, { method = 'GET', token, body, headers = {} } = {}) =>
  new Request(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

const callWorker = (testEnv, path, options) =>
  worker.fetch(makeRequest(path, options), testEnv.env, testEnv.ctx);

const loginToken = async (testEnv) => {
  const res = await callWorker(testEnv, '/api/admin/login', {
    method: 'POST',
    body: { password: 'test-admin-password' },
  });
  const data = await res.json();
  return data.token;
};

describe('Worker CRUD, public endpoints, backup and static asset routing', () => {
  let testEnv;
  let token;

  beforeEach(async () => {
    testEnv = await createTestWorkerEnv();
    token = await loginToken(testEnv);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await testEnv.dispose();
  });

  const seedLineAndDirection = async () => {
    const lineRes = await callWorker(testEnv, '/api/admin/lines', {
      method: 'POST',
      token,
      body: {
        id: 'line-test',
        category: 'metro',
        num: '9',
        nameZh: '9号线',
        nameEn: 'Line 9',
        color: '#123456',
        textColor: '#FFFFFF',
        status: 'live',
        path: '/metro/9',
        sortOrder: 1,
      },
    });
    expect(lineRes.status).toBe(201);
    const line = (await lineRes.json()).line;
    expect(line.to).toBe('/metro/9');

    const dirRes = await callWorker(testEnv, '/api/admin/directions', {
      method: 'POST',
      token,
      body: {
        id: 'dir-test',
        lineId: line.id,
        titleCn: '甲站——乙站',
        titleEn: 'Jia towards Yi',
        styleType: 'metro',
        sortOrder: 0,
      },
    });
    expect(dirRes.status).toBe(201);
    return { line, direction: (await dirRes.json()).direction };
  };

  it('manages lines, directions and batch stations, and serves legacy-compatible public JSON', async () => {
    const { line, direction } = await seedLineAndDirection();

    const invalidColor = await callWorker(testEnv, '/api/admin/lines', {
      method: 'POST',
      token,
      body: { nameZh: '测试', color: 'red', status: 'live' },
    });
    expect(invalidColor.status).toBe(400);

    const unsafePath = await callWorker(testEnv, '/api/admin/lines', {
      method: 'POST',
      token,
      body: { nameZh: '测试', path: '/metro/../evil', status: 'live' },
    });
    expect(unsafePath.status).toBe(400);

    const badUrl = await callWorker(
      testEnv,
      `/api/admin/directions/${direction.id}/stations/batch`,
      {
        method: 'PUT',
        token,
        body: { items: [{ title: '车站A', audioUrl: 'javascript:alert(1)' }] },
      },
    );
    expect(badUrl.status).toBe(400);

    const batchRes = await callWorker(
      testEnv,
      `/api/admin/directions/${direction.id}/stations/batch`,
      {
        method: 'PUT',
        token,
        body: {
          items: [
            {
              title: '车站甲',
              subtitle: 'Station A',
              destination: 'ToYi,JiaStart',
              audioUrl: 'https://cdn.example.com/a.mp3',
            },
            {
              title: '车站乙',
              subtitle: 'Station B',
              destination: ['ToJia'],
              audioUrl: 'https://cdn.example.com/b.mp3',
            },
          ],
        },
      },
    );
    expect(batchRes.status).toBe(200);
    const savedItems = (await batchRes.json()).items;
    expect(savedItems).toHaveLength(2);
    expect(savedItems[0].id).toBeTruthy();

    // 第二次批量保存：删除第二站、保留并修改第一站、追加第三站
    const batch2 = await callWorker(
      testEnv,
      `/api/admin/directions/${direction.id}/stations/batch`,
      {
        method: 'PUT',
        token,
        body: {
          items: [
            { ...savedItems[0], audioUrl: 'https://cdn.example.com/a-new.mp3' },
            { title: '车站丙', subtitle: 'Station C', audioUrl: 'https://cdn.example.com/c.mp3' },
          ],
        },
      },
    );
    const items2 = (await batch2.json()).items;
    expect(items2).toHaveLength(2);
    expect(items2[0].audioUrl || items2[0].src).toBeTruthy();

    const publicStations = await callWorker(
      testEnv,
      `/api/public/directions/${direction.id}/stations?key1=ToYi`,
    );
    expect(publicStations.status).toBe(200);
    const publicBody = await publicStations.json();
    expect(publicBody.stationRes).toHaveLength(1);
    expect(publicBody.stationRes[0]).toMatchObject({
      id: savedItems[0].id,
      title: '车站甲',
      subtitle: 'Station A',
      destination: ['ToYi', 'JiaStart'],
    });
    expect(publicBody.stationRes[0].src).toMatch(/^\/api\/public\/audio\//);
    expect(JSON.stringify(publicBody)).not.toContain('cdn.example.com');
    expect(publicStations.headers.get('cache-control')).toContain('no-store');

    const publicCatalog = await callWorker(testEnv, '/api/public/catalog');
    const pubBody = await publicCatalog.json();
    expect(pubBody.lines.map((item) => item.id)).toEqual([line.id]);
    expect(pubBody.directions[line.id]).toHaveLength(1);
    expect(publicCatalog.headers.get('cache-control')).toContain('public');

    // 城际双音频格式
    const icDirRes = await callWorker(testEnv, '/api/admin/directions', {
      method: 'POST',
      token,
      body: { lineId: line.id, titleCn: '城际方向', styleType: 'intercity' },
    });
    const icDir = (await icDirRes.json()).direction;
    await callWorker(testEnv, `/api/admin/directions/${icDir.id}/stations/batch`, {
      method: 'PUT',
      token,
      body: {
        items: [
          {
            title: '城际站',
            audioUrl: 'https://cdn.example.com/app.mp3',
            arrivedAudioUrl: 'https://cdn.example.com/arr.mp3',
          },
        ],
      },
    });
    const icPublic = await (
      await callWorker(testEnv, `/api/public/directions/${icDir.id}/stations`)
    ).json();
    expect(icPublic.stationRes[0].src.approach).toMatch(/^\/api\/public\/audio\//);
    expect(icPublic.stationRes[0].src.arrived).toMatch(/^\/api\/public\/audio\//);
    expect(JSON.stringify(icPublic)).not.toContain('cdn.example.com');

    // 级联删除：删除线路时方向与车站一并清除
    const delRes = await callWorker(testEnv, `/api/admin/lines/${line.id}`, {
      method: 'DELETE',
      token,
    });
    expect(delRes.status).toBe(200);
    const gone = await callWorker(testEnv, `/api/public/directions/${direction.id}/stations`);
    expect(gone.status).toBe(404);
  });

  it('copies stations from another direction and imports from external JSON URL safely', async () => {
    const { direction } = await seedLineAndDirection();
    await callWorker(testEnv, `/api/admin/directions/${direction.id}/stations/batch`, {
      method: 'PUT',
      token,
      body: {
        items: [{ title: '源站', subtitle: 'Source', audioUrl: 'https://cdn.example.com/s.mp3' }],
      },
    });

    const targetRes = await callWorker(testEnv, '/api/admin/directions', {
      method: 'POST',
      token,
      body: { lineId: direction.lineId, titleCn: '目标方向' },
    });
    const target = (await targetRes.json()).direction;

    const copyRes = await callWorker(testEnv, `/api/admin/directions/${target.id}/copy-from`, {
      method: 'POST',
      token,
      body: { sourceDirectionId: direction.id, mode: 'replace' },
    });
    expect(copyRes.status).toBe(200);
    expect((await copyRes.json()).copied).toBe(1);

    const importedPayload = {
      stationRes: [
        {
          title: '外部站',
          subtitle: 'External',
          destination: ['ExtKey'],
          src: {
            approach: 'https://cdn.example.com/ext-a.mp3',
            arrived: 'https://cdn.example.com/ext-b.mp3',
          },
        },
      ],
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(importedPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const importRes = await callWorker(testEnv, '/api/admin/import-json-url', {
      method: 'POST',
      token,
      body: { url: 'https://legacy.example.com/72-xjk-local.json' },
    });
    expect(importRes.status).toBe(200);
    const imported = (await importRes.json()).items;
    expect(imported[0].title).toBe('外部站');
    expect(imported[0].audioUrl).toBe('https://cdn.example.com/ext-a.mp3');
    expect(imported[0].arrivedAudioUrl).toBe('https://cdn.example.com/ext-b.mp3');

    const invalidProtocol = await callWorker(testEnv, '/api/admin/import-json-url', {
      method: 'POST',
      token,
      body: { url: 'file:///etc/passwd' },
    });
    expect(invalidProtocol.status).toBe(400);
  });

  it('exports and restores a full backup', async () => {
    await seedLineAndDirection();
    const exported = await (await callWorker(testEnv, '/api/admin/export', { token })).json();
    expect(exported.lines).toHaveLength(1);
    expect(exported.directions).toHaveLength(1);

    const importRes = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: exported,
    });
    expect(importRes.status).toBe(200);
    expect((await importRes.json()).counts.lines).toBe(1);

    const badImport = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: { lines: [{ id: 'a' }], directions: [], stations: [] },
    });
    expect(badImport.status).toBe(400);
  });

  it('routes static assets, admin noindex and dynamic SEO files through the Worker entry', async () => {
    await seedLineAndDirection();
    await callWorker(testEnv, '/api/admin/lines', {
      method: 'POST',
      token,
      body: { nameZh: '整理中线路', status: 'upcoming', path: '', color: '#112233' },
    });

    const apiRes = await callWorker(testEnv, '/api/public/catalog');
    expect(apiRes.status).toBe(200);
    expect(testEnv.assetsCalls).not.toContain('/api/public/catalog');

    const adminHtml = await callWorker(testEnv, '/admin');
    expect(adminHtml.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(testEnv.assetsCalls).toContain('/admin');

    const assetJs = await callWorker(testEnv, '/assets/app-abc123.js');
    expect(assetJs.headers.get('cache-control')).toContain('immutable');

    const robots = await (await callWorker(testEnv, '/robots.txt')).text();
    expect(robots).toContain('Disallow: /admin');
    expect(robots).toContain('Sitemap: https://metro.example.test/sitemap.xml');

    const sitemap = await (await callWorker(testEnv, '/sitemap.xml')).text();
    expect(sitemap).toContain('<loc>https://metro.example.test/metro/9</loc>');
    expect(sitemap).not.toContain('/admin');
    expect(sitemap).not.toContain('整理中线路');
    expect(sitemap).not.toContain('/stations/');

    const llms = await (await callWorker(testEnv, '/llms.txt')).text();
    expect(llms).toContain('9号线');
    expect(llms).not.toContain('/stations/');
  });
});
