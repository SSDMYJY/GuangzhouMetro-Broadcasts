import { afterEach, describe, expect, it } from 'vite-plus/test';
import worker from '../worker/src/index.ts';
import { createTestWorkerEnv } from './helpers/worker-env.mjs';

const BASE = 'http://localhost:8787';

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

describe('canonical site names shared across directions', () => {
  let testEnv;

  afterEach(async () => {
    if (testEnv) await testEnv.dispose();
    testEnv = undefined;
  });

  it('backfills site name_en via 0006 and manages names in global sites across all directions', async () => {
    testEnv = await createTestWorkerEnv({
      onBeforeMigration: async (file, db) => {
        if (file !== '0006_site_name_sync.sql') return;
        await db.batch([
          db.prepare(
            "INSERT INTO lines (id, category, num, name_zh, name_en, color, path, created_at, updated_at) VALUES ('l-mig', 'metro', 'M', 'M线', 'Line M', '#123456', '/metro/m', '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO directions (id, line_id, title_cn, created_at, updated_at) VALUES ('d-mig', 'l-mig', '迁移方向', '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO sites (id, name_zh, name_en, name_key, created_at, updated_at) VALUES ('site-mig', '公园前', '', '公园前', '2026-01-01', '2026-01-01')",
          ),
          db.prepare(
            "INSERT INTO station_items (id, direction_id, title, subtitle, audio_url, sort_order, site_id, created_at, updated_at) VALUES ('si-mig', 'd-mig', '公园前', 'Gongyuanqian', 'https://cdn.example.com/m.mp3', 0, 'site-mig', '2026-01-01', '2026-01-01')",
          ),
        ]);
      },
    });
    const login = await callWorker(testEnv, '/api/admin/login', {
      method: 'POST',
      body: { password: 'test-admin-password' },
    });
    const token = (await login.json()).token;

    const backfilledSite = await testEnv.db
      .prepare("SELECT name_en FROM sites WHERE id = 'site-mig'")
      .first();
    expect(backfilledSite.name_en).toBe('Gongyuanqian');

    await callWorker(testEnv, '/api/admin/lines', {
      method: 'POST',
      token,
      body: {
        id: 'l1',
        category: 'metro',
        num: '1',
        nameZh: '1号线',
        nameEn: 'Line 1',
        color: '#F3D03E',
        status: 'live',
        path: '/metro/1',
      },
    });
    for (const [id, titleCn] of [
      ['d1', '西塱—广州东站'],
      ['d2', '广州东站—西塱'],
    ]) {
      await callWorker(testEnv, '/api/admin/directions', {
        method: 'POST',
        token,
        body: { id, lineId: 'l1', titleCn, styleType: 'metro' },
      });
    }

    // 正、反方向写入同一站点（英文站名首次由自动建站点从报站 subtitle 补齐）
    const putBatch = (dirId, items) =>
      callWorker(testEnv, `/api/admin/directions/${dirId}/stations/batch`, {
        method: 'PUT',
        token,
        body: { items },
      });
    const d1Saved = await (
      await putBatch('d1', [
        { title: '嘉禾望岗', subtitle: 'Jiahewanggang', audioUrl: 'https://cdn.example.com/a.mp3' },
      ])
    ).json();
    await putBatch('d2', [
      { title: '嘉禾望岗', subtitle: 'Old En Name', audioUrl: 'https://cdn.example.com/b.mp3' },
    ]);
    const siteId = d1Saved.items[0].siteId;
    expect(siteId).toBeTruthy();
    const createdSite = await testEnv.db
      .prepare('SELECT name_en FROM sites WHERE id = ?')
      .bind(siteId)
      .first();
    expect(createdSite.name_en).toBe('Jiahewanggang');

    // 在站点管理修改中英文站名
    const renameRes = await callWorker(testEnv, `/api/admin/sites/${siteId}`, {
      method: 'PUT',
      token,
      body: { nameZh: '嘉禾望岗枢纽', nameEn: 'Jiahewanggang Hub' },
    });
    expect(renameRes.status).toBe(200);

    for (const dirId of ['d1', 'd2']) {
      const adminItems = await (
        await callWorker(testEnv, `/api/admin/directions/${dirId}/stations`, { token })
      ).json();
      expect(adminItems.items[0].title).toBe('嘉禾望岗枢纽');
      expect(adminItems.items[0].subtitle).toBe('Jiahewanggang Hub');
      expect(adminItems.items[0].siteName).toBe('嘉禾望岗枢纽');

      const pub = await (
        await callWorker(testEnv, `/api/public/directions/${dirId}/stations`)
      ).json();
      expect(pub.stationRes[0].title).toBe('嘉禾望岗枢纽');
      expect(pub.stationRes[0].subtitle).toBe('Jiahewanggang Hub');
    }

    // 英文名留空改名时：中文名仍全量同步，英文保留非空兜底
    await callWorker(testEnv, `/api/admin/sites/${siteId}`, {
      method: 'PUT',
      token,
      body: { nameZh: '嘉禾望岗东', nameEn: '' },
    });
    const pubAfterClear = await (
      await callWorker(testEnv, '/api/public/directions/d2/stations')
    ).json();
    expect(pubAfterClear.stationRes[0].title).toBe('嘉禾望岗东');
    expect(pubAfterClear.stationRes[0].subtitle).toBe('Jiahewanggang Hub');
  });
});
