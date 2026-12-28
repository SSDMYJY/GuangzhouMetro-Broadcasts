import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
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
  return (await res.json()).token;
};

describe('global sites management and station audio auto-linking', () => {
  let testEnv;
  let token;

  beforeEach(async () => {
    testEnv = await createTestWorkerEnv();
    token = await loginToken(testEnv);
  });

  afterEach(async () => {
    await testEnv.dispose();
  });

  const createLine = async (id, num, nameZh) => {
    const res = await callWorker(testEnv, '/api/admin/lines', {
      method: 'POST',
      token,
      body: {
        id,
        category: 'metro',
        num: String(num),
        nameZh,
        nameEn: `Line ${num}`,
        color: '#123456',
        status: 'live',
        path: `/metro/${num}`,
      },
    });
    expect(res.status).toBe(201);
    return (await res.json()).line;
  };

  const createDirection = async (id, lineId, titleCn, styleType = 'metro') => {
    const res = await callWorker(testEnv, '/api/admin/directions', {
      method: 'POST',
      token,
      body: { id, lineId, titleCn, styleType },
    });
    expect(res.status).toBe(201);
    return (await res.json()).direction;
  };

  const saveBatch = async (directionId, items) => {
    const res = await callWorker(testEnv, `/api/admin/directions/${directionId}/stations/batch`, {
      method: 'PUT',
      token,
      body: { items },
    });
    expect(res.status).toBe(200);
    return (await res.json()).items;
  };

  const getDirectionStations = async (directionId) => {
    const res = await callWorker(testEnv, `/api/admin/directions/${directionId}/stations`, {
      token,
    });
    expect(res.status).toBe(200);
    return (await res.json()).items;
  };

  const listSites = async () => {
    const res = await callWorker(testEnv, '/api/admin/sites', { token });
    expect(res.status).toBe(200);
    return (await res.json()).items;
  };

  const seedTwoLines = async () => {
    const lineA = await createLine('line-a', 2, '2号线');
    const lineB = await createLine('line-b', 3, '3号线');
    const dirA1 = await createDirection('dir-a1', lineA.id, '嘉禾望岗——广州南站');
    const dirB1 = await createDirection('dir-b1', lineB.id, '天河客运站——番禺广场');
    return { lineA, lineB, dirA1, dirB1 };
  };

  it('backfills legacy station_items into normalized unique sites during 0002 migration', async () => {
    const legacyEnv = await createTestWorkerEnv({
      onBeforeMigration: async (file, db) => {
        if (!file.startsWith('0002')) return;
        await db.batch([
          db.prepare(
            "INSERT INTO lines (id, category, num, name_zh, path, created_at, updated_at) VALUES ('l1', 'metro', '1', '1号线', '/metro/1', '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO directions (id, line_id, title_cn, created_at, updated_at) VALUES ('d1', 'l1', '方向一', '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO directions (id, line_id, title_cn, created_at, updated_at) VALUES ('d2', 'l1', '方向二', '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO station_items (id, direction_id, title, audio_url, sort_order, created_at, updated_at) VALUES ('si1', 'd1', '旧站甲', 'https://cdn.example.com/1.mp3', 0, '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO station_items (id, direction_id, title, audio_url, sort_order, created_at, updated_at) VALUES ('si2', 'd2', ' 旧站 甲 ', 'https://cdn.example.com/2.mp3', 0, '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO station_items (id, direction_id, title, audio_url, sort_order, created_at, updated_at) VALUES ('si3', 'd1', '旧站乙', 'https://cdn.example.com/3.mp3', 1, '2026-01-01', '2026-01-01')",
          ),
        ]);
      },
    });
    try {
      const rows = await legacyEnv.db
        .prepare('SELECT id, site_id FROM station_items ORDER BY id ASC')
        .all();
      const sites = await legacyEnv.db.prepare('SELECT * FROM sites').all();
      expect(sites.results).toHaveLength(2);
      expect(rows.results[0].site_id).toBeTruthy();
      expect(rows.results[0].site_id).toBe(rows.results[1].site_id);
      expect(rows.results[2].site_id).toBeTruthy();
      expect(rows.results[2].site_id).not.toBe(rows.results[0].site_id);
    } finally {
      await legacyEnv.dispose();
    }
  });

  it('manages global sites CRUD with auth, no-store/noindex headers and duplicate guards', async () => {
    const unauthorized = await callWorker(testEnv, '/api/admin/sites');
    expect(unauthorized.status).toBe(401);

    const createRes = await callWorker(testEnv, '/api/admin/sites', {
      method: 'POST',
      token,
      body: { nameZh: '公园前', nameEn: 'Gongyuanqian' },
    });
    expect(createRes.status).toBe(201);
    expect(createRes.headers.get('cache-control')).toContain('no-store');
    expect(createRes.headers.get('x-robots-tag')).toContain('noindex');
    const site = (await createRes.json()).site;
    expect(site.nameZh).toBe('公园前');

    const dupRes = await callWorker(testEnv, '/api/admin/sites', {
      method: 'POST',
      token,
      body: { nameZh: ' 公园 前 ' },
    });
    expect(dupRes.status).toBe(400);

    const renameRes = await callWorker(testEnv, `/api/admin/sites/${site.id}`, {
      method: 'PUT',
      token,
      body: { nameZh: '公园前站', nameEn: 'Gongyuanqian Station' },
    });
    expect(renameRes.status).toBe(200);
    expect((await renameRes.json()).site.nameZh).toBe('公园前站');

    const invalidRename = await callWorker(testEnv, `/api/admin/sites/${site.id}`, {
      method: 'PUT',
      token,
      body: { nameZh: '   ' },
    });
    expect(invalidRename.status).toBe(400);

    const catalog = await (await callWorker(testEnv, '/api/admin/catalog', { token })).json();
    expect(catalog.summary.sites).toBe(1);
    expect(catalog.summary.stations).toBe(0);

    const delRes = await callWorker(testEnv, `/api/admin/sites/${site.id}`, {
      method: 'DELETE',
      token,
    });
    expect(delRes.status).toBe(200);
    expect(await listSites()).toHaveLength(0);
  });

  it('auto-creates and shares sites across lines on audio save and returns siteId publicly', async () => {
    const { lineA, lineB, dirA1, dirB1 } = await seedTwoLines();

    const itemsA = await saveBatch(dirA1.id, [
      { title: '嘉禾望岗', subtitle: 'Jiahewanggang', audioUrl: 'https://cdn.example.com/a1.mp3' },
      { title: '广州南站', subtitle: 'Guangzhounan', audioUrl: 'https://cdn.example.com/a2.mp3' },
    ]);
    expect(itemsA[0].siteId).toBeTruthy();
    expect(itemsA[1].siteId).toBeTruthy();

    const itemsB = await saveBatch(dirB1.id, [
      {
        title: ' 广州南站 ',
        subtitle: 'Guangzhou South Railway',
        audioUrl: 'https://cdn.example.com/b1.mp3',
      },
      { title: '珠江新城', siteId: null, audioUrl: 'https://cdn.example.com/b2.mp3' },
    ]);
    expect(itemsB[0].siteId).toBe(itemsA[1].siteId);
    expect(itemsB[1].siteId).toBeNull();

    const sites = await listSites();
    expect(sites).toHaveLength(2);
    expect(sites.some((item) => item.nameZh === '珠江新城')).toBe(false);
    const southSite = sites.find((item) => item.id === itemsA[1].siteId);
    expect(southSite.itemCount).toBe(2);
    expect(southSite.lines.map((line) => line.id).sort()).toEqual([lineA.id, lineB.id].sort());

    const filtered = await (
      await callWorker(testEnv, `/api/admin/sites?lineId=${lineA.id}`, { token })
    ).json();
    expect(filtered.items.map((item) => item.id).sort()).toEqual(
      itemsA.map((item) => item.siteId).sort(),
    );

    const publicRes = await callWorker(testEnv, `/api/public/directions/${dirB1.id}/stations`);
    expect(publicRes.status).toBe(200);
    const publicBody = await publicRes.json();
    expect(publicBody.stationRes[0].siteId).toBe(southSite.id);
    expect(publicBody.stationRes[1].siteId).toBeNull();
    expect(publicBody.stationRes[0].src).toMatch(/^\/api\/public\/audio\//);
    expect(JSON.stringify(publicBody)).not.toContain('cdn.example.com');

    const catalog = await (await callWorker(testEnv, '/api/admin/catalog', { token })).json();
    expect(catalog.summary.sites).toBe(2);
    expect(catalog.summary.stations).toBe(4);
  });

  it('supports manual rebind, safe site deletion, sync and merge without losing audio', async () => {
    const { dirA1 } = await seedTwoLines();
    const siteS1 = (
      await (
        await callWorker(testEnv, '/api/admin/sites', {
          method: 'POST',
          token,
          body: { nameZh: '广州南站', nameEn: 'Guangzhou South' },
        })
      ).json()
    ).site;
    const aliasSite = (
      await (
        await callWorker(testEnv, '/api/admin/sites', {
          method: 'POST',
          token,
          body: { nameZh: '南站别名', nameEn: '' },
        })
      ).json()
    ).site;

    const saved = await saveBatch(dirA1.id, [
      { title: '广州南站', audioUrl: 'https://cdn.example.com/gz.mp3', siteId: siteS1.id },
      { title: '自定义行', audioUrl: 'https://cdn.example.com/custom.mp3', siteId: aliasSite.id },
    ]);
    expect(saved[1].siteId).toBe(aliasSite.id);

    const rebindRes = await callWorker(testEnv, `/api/admin/station-items/${saved[0].id}/site`, {
      method: 'PUT',
      token,
      body: { siteId: aliasSite.id },
    });
    expect(rebindRes.status).toBe(200);

    const aliasDetail = await (
      await callWorker(testEnv, `/api/admin/sites/${aliasSite.id}`, { token })
    ).json();
    expect(aliasDetail.items).toHaveLength(2);
    expect(aliasDetail.items[0].directionTitle).toBe('嘉禾望岗——广州南站');
    const afterRebind = await getDirectionStations(dirA1.id);
    expect(afterRebind[0].audioUrl).toBe('https://cdn.example.com/gz.mp3');

    const deleteAlias = await callWorker(testEnv, `/api/admin/sites/${aliasSite.id}`, {
      method: 'DELETE',
      token,
    });
    expect(deleteAlias.status).toBe(200);
    const afterDelete = await getDirectionStations(dirA1.id);
    expect(afterDelete).toHaveLength(2);
    expect(afterDelete.every((row) => row.siteId === null)).toBe(true);
    expect(afterDelete[0].audioUrl).toBe('https://cdn.example.com/gz.mp3');

    // 显式保留 siteId: null 的批量保存不会立刻又自动建站点
    await saveBatch(
      dirA1.id,
      afterDelete.map((row) => ({
        id: row.id,
        title: row.title,
        audioUrl: row.audioUrl,
        siteId: null,
      })),
    );
    expect(await listSites()).toHaveLength(1);

    // 手工触发补建同步
    const syncRes = await callWorker(testEnv, '/api/admin/sites/sync', {
      method: 'POST',
      token,
    });
    expect(syncRes.status).toBe(200);
    expect((await syncRes.json()).linked).toBe(2);
    const syncedSites = await listSites();
    expect(syncedSites).toHaveLength(2);

    // 合并站点：把同步出的「自定义行」站点合并回广州南站，并补充英文名
    const customSite = syncedSites.find((item) => item.nameZh === '自定义行');
    await callWorker(testEnv, `/api/admin/sites/${customSite.id}`, {
      method: 'PUT',
      token,
      body: { nameZh: '自定义行', nameEn: 'Custom Name' },
    });
    const mergeRes = await callWorker(testEnv, `/api/admin/sites/${customSite.id}/merge`, {
      method: 'POST',
      token,
      body: { targetSiteId: siteS1.id },
    });
    expect(mergeRes.status).toBe(200);
    expect((await mergeRes.json()).moved).toBe(1);
    const mergedTarget = await (
      await callWorker(testEnv, `/api/admin/sites/${siteS1.id}`, { token })
    ).json();
    expect(mergedTarget.site.nameEn).toBe('Guangzhou South');
    expect(mergedTarget.items.some((item) => item.title === '自定义行')).toBe(true);

    const selfMerge = await callWorker(testEnv, `/api/admin/sites/${siteS1.id}/merge`, {
      method: 'POST',
      token,
      body: { targetSiteId: siteS1.id },
    });
    expect(selfMerge.status).toBe(400);
  });

  it('keeps site links on copy-from, single station create/update and line deletion cleanup', async () => {
    const { lineA, dirA1, dirB1 } = await seedTwoLines();
    const itemsA = await saveBatch(dirA1.id, [
      { title: '昌岗', audioUrl: 'https://cdn.example.com/cg1.mp3' },
      { title: '江南西', audioUrl: 'https://cdn.example.com/jnx.mp3' },
    ]);

    const dirA2 = await createDirection('dir-a2', lineA.id, '反向方向');
    const copyRes = await callWorker(testEnv, `/api/admin/directions/${dirA2.id}/copy-from`, {
      method: 'POST',
      token,
      body: { sourceDirectionId: dirA1.id, mode: 'replace' },
    });
    expect(copyRes.status).toBe(200);
    const copiedItems = await getDirectionStations(dirA2.id);
    expect(copiedItems.map((row) => row.siteId)).toEqual(itemsA.map((row) => row.siteId));

    const singleRes = await callWorker(testEnv, `/api/admin/directions/${dirB1.id}/stations`, {
      method: 'POST',
      token,
      body: { title: '昌岗', audioUrl: 'https://cdn.example.com/cg-other.mp3' },
    });
    expect(singleRes.status).toBe(201);
    const singleBody = await singleRes.json();
    expect(singleBody.siteId).toBe(itemsA[0].siteId);

    const unlinkedSingle = await callWorker(testEnv, `/api/admin/directions/${dirB1.id}/stations`, {
      method: 'POST',
      token,
      body: { title: '昌岗', siteId: null, audioUrl: 'https://cdn.example.com/cg-null.mp3' },
    });
    expect((await unlinkedSingle.json()).siteId).toBeNull();

    const putSingle = await callWorker(testEnv, `/api/admin/stations/${singleBody.id}`, {
      method: 'PUT',
      token,
      body: {
        title: '江南西',
        audioUrl: 'https://cdn.example.com/cg-updated.mp3',
        siteId: itemsA[1].siteId,
      },
    });
    expect(putSingle.status).toBe(200);
    expect((await putSingle.json()).siteId).toBe(itemsA[1].siteId);

    const siteCountBefore = (await listSites()).length;
    const delLine = await callWorker(testEnv, `/api/admin/lines/${lineA.id}`, {
      method: 'DELETE',
      token,
    });
    expect(delLine.status).toBe(200);
    expect((await listSites()).length).toBe(siteCountBefore);
  });

  it('round-trips v2 backups with site links and restores legacy v1 backups safely', async () => {
    const { dirA1 } = await seedTwoLines();
    const manualSite = (
      await (
        await callWorker(testEnv, '/api/admin/sites', {
          method: 'POST',
          token,
          body: { nameZh: '枢纽站', nameEn: 'Hub' },
        })
      ).json()
    ).site;
    await saveBatch(dirA1.id, [
      { title: '枢纽站', audioUrl: 'https://cdn.example.com/h.mp3', siteId: manualSite.id },
      { title: '暂不关联站', audioUrl: 'https://cdn.example.com/u.mp3', siteId: null },
    ]);

    const exported = await (await callWorker(testEnv, '/api/admin/export', { token })).json();
    expect(exported.formatVersion).toBe(2);
    expect(exported.sites).toHaveLength(1);

    const restoreV2 = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: exported,
    });
    expect(restoreV2.status).toBe(200);
    expect((await restoreV2.json()).counts.sites).toBe(1);
    const restoredItems = await getDirectionStations(dirA1.id);
    expect(restoredItems[0].siteId).toBe(manualSite.id);
    expect(restoredItems[1].siteId).toBeNull();

    // 非法引用在清库前即被拒绝，不破坏现有数据
    const badPayload = JSON.parse(JSON.stringify(exported));
    badPayload.stations[0].siteId = 'missing-site-id';
    const badImport = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: badPayload,
    });
    expect(badImport.status).toBe(400);
    const catalogAfterBad = await (
      await callWorker(testEnv, '/api/admin/catalog', { token })
    ).json();
    expect(catalogAfterBad.lines).toHaveLength(2);

    // 旧版 v1 备份（无 sites、无 siteId）恢复后自动补建并关联
    const legacyPayload = JSON.parse(JSON.stringify(exported));
    legacyPayload.formatVersion = 1;
    delete legacyPayload.sites;
    legacyPayload.stations.forEach((row) => delete row.siteId);
    const restoreV1 = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: legacyPayload,
    });
    expect(restoreV1.status).toBe(200);
    expect((await restoreV1.json()).counts.sites).toBe(2);
    const legacyItems = await getDirectionStations(dirA1.id);
    expect(legacyItems.every((row) => row.siteId)).toBe(true);
  });
});
