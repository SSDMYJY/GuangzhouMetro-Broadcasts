import { afterEach, describe, expect, it } from 'vite-plus/test';
import worker from '../worker/src/index.ts';
import { createTestWorkerEnv } from './helpers/worker-env.mjs';

const BASE = 'http://localhost:8787';
const SHELL_HTML =
  '<!doctype html><html><head><meta charset="utf-8" /><title>测试</title></head><body><div id="app"></div></body></html>';

const makeRequest = (path, { method = 'GET', token, body } = {}) =>
  new Request(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
  return (await res.json()).token;
};

const createLineAndDirection = async (testEnv, token, { id, num, color, nameZh }) => {
  const lineRes = await callWorker(testEnv, '/api/admin/lines', {
    method: 'POST',
    token,
    body: {
      id,
      category: 'metro',
      num,
      nameZh: nameZh || `${num}号线`,
      nameEn: `Line ${num}`,
      color,
      status: 'live',
      path: `/metro/${id}`,
      sortOrder: 1,
    },
  });
  expect(lineRes.status).toBe(201);
  const line = (await lineRes.json()).line;

  const dirRes = await callWorker(testEnv, '/api/admin/directions', {
    method: 'POST',
    token,
    body: {
      id: `${id}-dir`,
      lineId: line.id,
      titleCn: '起点——终点',
      styleType: 'metro',
      sortOrder: 0,
    },
  });
  expect(dirRes.status).toBe(201);
  return { line, direction: (await dirRes.json()).direction };
};

describe('station order numbers and capsule line map', () => {
  let testEnv;

  afterEach(async () => {
    await testEnv?.dispose();
  });

  it('backfills station_no by direction sort_order during migration 0004', async () => {
    testEnv = await createTestWorkerEnv({
      onBeforeMigration: async (file, db) => {
        if (file !== '0004_station_numbers.sql') return;
        await db.batch([
          db.prepare(
            "INSERT INTO lines (id, name_zh, num, created_at, updated_at) VALUES ('legacy-line', '旧线', '7', '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO directions (id, line_id, title_cn, created_at, updated_at) VALUES ('legacy-dir', 'legacy-line', '旧方向', '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO station_items (id, direction_id, title, sort_order, created_at, updated_at) VALUES ('s2', 'legacy-dir', '第二站', 1, '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO station_items (id, direction_id, title, sort_order, created_at, updated_at) VALUES ('s1', 'legacy-dir', '第一站', 0, '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO station_items (id, direction_id, title, sort_order, created_at, updated_at) VALUES ('s3', 'legacy-dir', '第三站', 2, '2026-01-01', '2026-01-01')",
          ),
        ]);
      },
    });

    const rows = await testEnv.db
      .prepare('SELECT id, station_no FROM station_items ORDER BY sort_order ASC')
      .all();
    expect(rows.results).toEqual([
      { id: 's1', station_no: 1 },
      { id: 's2', station_no: 2 },
      { id: 's3', station_no: 3 },
    ]);
  });

  it('persists order numbers, validates uniqueness with transfer exception and renders SSR capsules', async () => {
    testEnv = await createTestWorkerEnv();
    testEnv.env.ASSETS = {
      fetch: async () =>
        new Response(SHELL_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
    };
    const token = await loginToken(testEnv);
    const { line, direction } = await createLineAndDirection(testEnv, token, {
      id: 'line-11',
      num: '',
      nameZh: '11号线',
      color: '#8A8D08',
    });

    const invalidFormat = await callWorker(
      testEnv,
      `/api/admin/directions/${direction.id}/stations/batch`,
      {
        method: 'PUT',
        token,
        body: { items: [{ title: '甲站', stationNo: '11-03', audioUrl: '' }] },
      },
    );
    expect(invalidFormat.status).toBe(400);

    const duplicateRes = await callWorker(
      testEnv,
      `/api/admin/directions/${direction.id}/stations/batch`,
      {
        method: 'PUT',
        token,
        body: {
          items: [
            { title: '甲站', stationNo: 3, audioUrl: '' },
            { title: '乙站', stationNo: 3, audioUrl: '' },
          ],
        },
      },
    );
    expect(duplicateRes.status).toBe(400);

    const saveRes = await callWorker(
      testEnv,
      `/api/admin/directions/${direction.id}/stations/batch`,
      {
        method: 'PUT',
        token,
        body: {
          items: [
            { title: '起点站', stationNo: 1, audioUrl: 'https://cdn.example.com/1.mp3' },
            { title: '第三站', stationNo: '03', audioUrl: 'https://cdn.example.com/3.mp3' },
            {
              title: '第二十二站',
              stationNo: 22,
              audioUrl: 'https://cdn.example.com/22.mp3',
            },
          ],
        },
      },
    );
    expect(saveRes.status).toBe(200);
    const savedItems = (await saveRes.json()).items;
    expect(savedItems.map((item) => item.stationNo)).toEqual([1, 3, 22]);
    expect(line.codePrefix).toBe('11');

    const publicRes = await callWorker(testEnv, `/api/public/directions/${direction.id}/stations`);
    const publicBody = await publicRes.json();
    expect(publicBody.line).toMatchObject({ num: '', codePrefix: '11', color: '#8A8D08' });
    expect(publicBody.stationRes.map((item) => item.stationNo)).toEqual([1, 3, 22]);

    const ssrRes = await callWorker(testEnv, `/stations/metro?direction=${direction.id}`);
    expect(ssrRes.status).toBe(200);
    const html = await ssrRes.text();
    expect(html).toContain('data-code="11-01"');
    expect(html).toContain('data-code="11-03"');
    expect(html).toContain('--line-map-color:#8A8D08');
    expect(html).toContain('"line":{"id":"line-11"');
    expect(html).toContain('"codePrefix":"11"');

    const singlePost = await callWorker(testEnv, `/api/admin/directions/${direction.id}/stations`, {
      method: 'POST',
      token,
      body: { title: '新增站', stationNo: 3, audioUrl: '' },
    });
    expect(singlePost.status).toBe(400);

    const singleOk = await callWorker(testEnv, `/api/admin/directions/${direction.id}/stations`, {
      method: 'POST',
      token,
      body: { title: '自动补号站', audioUrl: '' },
    });
    expect(singleOk.status).toBe(201);
    expect((await singleOk.json()).stationNo).toBe(23);

    // 同一全局站点（换乘站）关联的记录允许共用顺序编号，并返回其他线路颜色作换乘色标
    const siteRes = await callWorker(testEnv, '/api/admin/sites', {
      method: 'POST',
      token,
      body: { nameZh: '换乘枢纽', nameEn: 'Transfer Hub' },
    });
    const site = (await siteRes.json()).site;
    const other = await createLineAndDirection(testEnv, token, {
      id: 'line-2',
      num: '2',
      color: '#C8102E',
    });
    await callWorker(testEnv, `/api/admin/directions/${other.direction.id}/stations/batch`, {
      method: 'PUT',
      token,
      body: {
        items: [
          {
            title: '换乘枢纽',
            stationNo: 8,
            siteId: site.id,
            audioUrl: 'https://cdn.example.com/t.mp3',
          },
        ],
      },
    });

    const transferDup = await callWorker(
      testEnv,
      `/api/admin/directions/${direction.id}/stations/batch`,
      {
        method: 'PUT',
        token,
        body: {
          items: [
            { title: '起点站', stationNo: 1, audioUrl: 'https://cdn.example.com/1.mp3' },
            {
              title: '换乘枢纽',
              stationNo: 8,
              siteId: site.id,
              audioUrl: 'https://cdn.example.com/t1.mp3',
            },
            {
              title: '换乘枢纽支线',
              stationNo: 8,
              siteId: site.id,
              audioUrl: 'https://cdn.example.com/t2.mp3',
            },
          ],
        },
      },
    );
    expect(transferDup.status).toBe(200);

    const afterTransfer = await (
      await callWorker(testEnv, `/api/public/directions/${direction.id}/stations`)
    ).json();
    expect(afterTransfer.stationRes[1].stationNo).toBe(8);
    expect(afterTransfer.stationRes[1].transferColors).toContain('#C8102E');
    expect(afterTransfer.stationRes[1].transferLines).toHaveLength(1);
    expect(afterTransfer.stationRes[1].transferLines[0]).toMatchObject({
      id: 'line-2',
      num: '2',
      nameZh: '2号线',
      nameEn: 'Line 2',
      color: '#C8102E',
    });
    expect(afterTransfer.stationRes[0].transferLines).toEqual([]);

    const exported = await (await callWorker(testEnv, '/api/admin/export', { token })).json();
    const exportedNumbers = exported.stations
      .filter((row) => row.directionId === direction.id)
      .map((row) => row.stationNo);
    expect(exportedNumbers).toEqual([1, 8, 8]);
  });

  it('shares site numbers across directions of a line and reverses numbers without moving stations', async () => {
    testEnv = await createTestWorkerEnv();
    const token = await loginToken(testEnv);
    const { line, direction: dirA } = await createLineAndDirection(testEnv, token, {
      id: 'line-3',
      num: '3',
      nameZh: '3号线',
      color: '#FFD100',
    });
    const dirBRes = await callWorker(testEnv, '/api/admin/directions', {
      method: 'POST',
      token,
      body: {
        id: 'line-3-dir-b',
        lineId: line.id,
        titleCn: '终点——起点',
        styleType: 'metro',
        sortOrder: 1,
      },
    });
    expect(dirBRes.status).toBe(201);
    const dirB = (await dirBRes.json()).direction;

    const saveA = await callWorker(testEnv, `/api/admin/directions/${dirA.id}/stations/batch`, {
      method: 'PUT',
      token,
      body: {
        items: [
          { title: '甲站', stationNo: 1, audioUrl: '' },
          { title: '乙站', stationNo: 2, audioUrl: '' },
          { title: '丙站', stationNo: 3, audioUrl: '' },
        ],
      },
    });
    expect(saveA.status).toBe(200);

    // 反向方向站序相反，但同一全局站点自动使用本线路共享编号（甲=1、乙=2、丙=3）
    const saveB = await callWorker(testEnv, `/api/admin/directions/${dirB.id}/stations/batch`, {
      method: 'PUT',
      token,
      body: {
        items: [
          { title: '丙站', stationNo: 1, audioUrl: '' },
          { title: '乙站', stationNo: 2, audioUrl: '' },
          { title: '甲站', stationNo: 3, audioUrl: '' },
        ],
      },
    });
    expect(saveB.status).toBe(200);
    expect((await saveB.json()).items.map((item) => item.stationNo)).toEqual([3, 2, 1]);

    const overviewRes = await callWorker(testEnv, `/api/admin/lines/${line.id}/station-numbers`, {
      token,
    });
    expect(overviewRes.status).toBe(200);
    const overview = await overviewRes.json();
    expect(overview.line.codePrefix).toBe('3');
    expect(overview.items.map((item) => item.nameZh)).toEqual(['甲站', '乙站', '丙站']);
    expect(overview.items.map((item) => item.stationNo)).toEqual([1, 2, 3]);

    const dupRes = await callWorker(testEnv, `/api/admin/lines/${line.id}/station-numbers`, {
      method: 'PUT',
      token,
      body: {
        items: overview.items.map((item) => ({ siteId: item.siteId, stationNo: 2 })),
      },
    });
    expect(dupRes.status).toBe(400);

    const badFormat = await callWorker(testEnv, `/api/admin/lines/${line.id}/station-numbers`, {
      method: 'PUT',
      token,
      body: { items: overview.items.map((item) => ({ siteId: item.siteId, stationNo: '3-01' })) },
    });
    expect(badFormat.status).toBe(400);

    // 一键反向编号：只把数字从 1,2,3 变为 3,2,1，返回项顺序（siteId）保持不变
    const reverseRes = await callWorker(testEnv, `/api/admin/lines/${line.id}/station-numbers`, {
      method: 'PUT',
      token,
      body: {
        items: overview.items.map((item, index) => ({
          siteId: item.siteId,
          stationNo: overview.items.length - index,
        })),
      },
    });
    expect(reverseRes.status).toBe(200);
    const reversed = await reverseRes.json();
    expect(reversed.items.map((item) => item.siteId)).toEqual(
      overview.items.map((item) => item.siteId),
    );
    expect(reversed.items.map((item) => item.stationNo)).toEqual([3, 2, 1]);
    expect(reversed.items.map((item) => item.code)).toEqual(['3-03', '3-02', '3-01']);

    // 两个方向车站顺序均未改变，编号同步变成共享值
    const publicA = await (
      await callWorker(testEnv, `/api/public/directions/${dirA.id}/stations`)
    ).json();
    expect(publicA.stationRes.map((item) => item.title)).toEqual(['甲站', '乙站', '丙站']);
    expect(publicA.stationRes.map((item) => item.stationNo)).toEqual([3, 2, 1]);

    const publicB = await (
      await callWorker(testEnv, `/api/public/directions/${dirB.id}/stations`)
    ).json();
    expect(publicB.stationRes.map((item) => item.title)).toEqual(['丙站', '乙站', '甲站']);
    expect(publicB.stationRes.map((item) => item.stationNo)).toEqual([1, 2, 3]);

    // 方向内单条改号不会覆盖站点共享编号
    const firstItemId = publicA.stationRes[0].id;
    const singlePut = await callWorker(testEnv, `/api/admin/stations/${firstItemId}`, {
      method: 'PUT',
      token,
      body: { title: '甲站', stationNo: 99, audioUrl: '' },
    });
    expect(singlePut.status).toBe(200);
    expect((await singlePut.json()).stationNo).toBe(3);

    const exported = await (await callWorker(testEnv, '/api/admin/export', { token })).json();
    expect(exported.siteLineNumbers).toHaveLength(3);
    expect(exported.siteLineNumbers.every((row) => row.lineId === line.id)).toBe(true);
  });
});
