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

const loginToken = async (testEnv) => {
  const res = await callWorker(testEnv, '/api/admin/login', {
    method: 'POST',
    body: { password: 'test-admin-password' },
  });
  expect(res.status).toBe(200);
  return (await res.json()).token;
};

const buildLine = (id, num, nameZh, path) => ({
  id,
  category: 'metro',
  num,
  nameZh,
  nameEn: `Line ${num}`,
  color: '#008080',
  status: 'live',
  path,
  sortOrder: 1,
});

const seedExistingLine = async (testEnv, token) => {
  const res = await callWorker(testEnv, '/api/admin/lines', {
    method: 'POST',
    token,
    body: buildLine('keep-line', '1', '原有线路', '/metro/keep-1'),
  });
  expect(res.status).toBe(201);
};

const exportLines = async (testEnv, token) =>
  (await (await callWorker(testEnv, '/api/admin/export', { token })).json()).lines.map((l) => l.id);

const makeConflictBackup = () => ({
  formatVersion: 2,
  exportedAt: '2027-01-01T00:00:00.000Z',
  lines: [buildLine('imp-line', '8', '8号线', '/metro/imp-8')],
  directions: [
    { id: 'imp-dir', lineId: 'imp-line', titleCn: '起点——终点', styleType: 'metro', sortOrder: 0 },
  ],
  sites: [
    { id: 'site-a', nameZh: '甲站', nameEn: 'Station A' },
    { id: 'site-b', nameZh: '乙站', nameEn: 'Station B' },
  ],
  siteLineNumbers: [
    { siteId: 'site-a', lineId: 'imp-line', stationNo: 5 },
    { siteId: 'site-b', lineId: 'imp-line', stationNo: 5 },
  ],
  stations: [
    {
      id: 'st-a',
      directionId: 'imp-dir',
      title: '甲站',
      stationNo: 5,
      siteId: 'site-a',
      sortOrder: 1,
      audioUrl: 'https://cdn.example.com/a.mp3',
    },
    {
      id: 'st-b',
      directionId: 'imp-dir',
      title: '乙站',
      stationNo: 5,
      siteId: 'site-b',
      sortOrder: 2,
      audioUrl: 'https://cdn.example.com/b.mp3',
    },
  ],
});

describe('backup import station-number conflicts', () => {
  let testEnv;

  afterEach(async () => {
    await testEnv?.dispose();
    testEnv = null;
  });

  it('returns 409 with conflict details before deleting data, then reassigns numbers on overwrite', async () => {
    testEnv = await createTestWorkerEnv();
    const token = await loginToken(testEnv);
    await seedExistingLine(testEnv, token);
    const backup = makeConflictBackup();

    const conflictRes = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: backup,
    });
    expect(conflictRes.status).toBe(409);
    const conflictBody = await conflictRes.json();
    expect(conflictBody.code).toBe('BACKUP_NUMBER_CONFLICT');
    expect(conflictBody.conflictCount).toBeGreaterThanOrEqual(1);
    expect(conflictBody.conflicts[0].stationNo).toBe(5);
    expect(conflictBody.conflicts[0].message).toContain('5');

    // 409 时旧数据必须完整保留，不能出现删表后中途报错
    const afterConflictIds = await exportLines(testEnv, token);
    expect(afterConflictIds).toContain('keep-line');
    expect(afterConflictIds).not.toContain('imp-line');

    const overwriteRes = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: { ...backup, overwriteConflicts: true },
    });
    expect(overwriteRes.status).toBe(200);
    expect((await overwriteRes.json()).ok).toBe(true);

    const exported = await (await callWorker(testEnv, '/api/admin/export', { token })).json();
    expect(exported.lines.map((l) => l.id)).not.toContain('keep-line');
    const mappings = exported.siteLineNumbers.filter((m) => m.lineId === 'imp-line');
    expect(mappings).toHaveLength(2);
    const nos = mappings.map((m) => m.stationNo);
    expect(new Set(nos).size).toBe(2);
    expect(nos).toContain(5);

    const stationPayload = await (
      await callWorker(testEnv, '/api/public/directions/imp-dir/stations')
    ).json();
    const stationNos = stationPayload.stationRes.map((s) => s.stationNo);
    expect(new Set(stationNos).size).toBe(2);
  });

  it('handles duplicate site-line mapping pairs (last wins) and legacy batch duplicates on overwrite', async () => {
    testEnv = await createTestWorkerEnv();
    const token = await loginToken(testEnv);

    const pairBackup = {
      ...makeConflictBackup(),
      siteLineNumbers: [
        { siteId: 'site-a', lineId: 'imp-line', stationNo: 2 },
        { siteId: 'site-a', lineId: 'imp-line', stationNo: 7 },
        { siteId: 'site-b', lineId: 'imp-line', stationNo: 7 },
      ],
    };
    const pairFirst = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: pairBackup,
    });
    expect(pairFirst.status).toBe(409);

    const pairOverwrite = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: { ...pairBackup, overwriteConflicts: true },
    });
    expect(pairOverwrite.status).toBe(200);
    const pairExported = await (await callWorker(testEnv, '/api/admin/export', { token })).json();
    const siteAMapping = pairExported.siteLineNumbers.find(
      (m) => m.lineId === 'imp-line' && m.siteId === 'site-a',
    );
    expect(siteAMapping.stationNo).toBe(7);
    const siteBMapping = pairExported.siteLineNumbers.find(
      (m) => m.lineId === 'imp-line' && m.siteId === 'site-b',
    );
    expect(siteBMapping.stationNo).not.toBe(7);

    // 旧版无 sites / siteLineNumbers 备份：不同自动站点在同一方向指定重复 stationNo
    const legacyBackup = {
      lines: pairBackup.lines,
      directions: pairBackup.directions,
      stations: [
        {
          id: 'legacy-1',
          directionId: 'imp-dir',
          title: '旧站甲',
          stationNo: 4,
          sortOrder: 1,
          audioUrl: 'https://cdn.example.com/l1.mp3',
        },
        {
          id: 'legacy-2',
          directionId: 'imp-dir',
          title: '旧站乙',
          stationNo: 4,
          sortOrder: 2,
          audioUrl: 'https://cdn.example.com/l2.mp3',
        },
      ],
    };
    const legacyFirst = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: legacyBackup,
    });
    expect(legacyFirst.status).toBe(409);
    expect((await legacyFirst.json()).code).toBe('BACKUP_NUMBER_CONFLICT');

    const legacyOverwrite = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: { ...legacyBackup, overwriteConflicts: true },
    });
    expect(legacyOverwrite.status).toBe(200);
    const legacyStations = await (
      await callWorker(testEnv, '/api/public/directions/imp-dir/stations')
    ).json();
    expect(legacyStations.stationRes.map((s) => s.stationNo).sort((a, b) => a - b)).toEqual([4, 5]);
  });

  it('keeps structural errors as 400 even when overwriteConflicts is true', async () => {
    testEnv = await createTestWorkerEnv();
    const token = await loginToken(testEnv);
    await seedExistingLine(testEnv, token);

    const invalidBackup = makeConflictBackup();
    invalidBackup.siteLineNumbers[0].stationNo = 0;
    const res = await callWorker(testEnv, '/api/admin/import', {
      method: 'POST',
      token,
      body: { ...invalidBackup, overwriteConflicts: true },
    });
    expect(res.status).toBe(400);
    expect(await exportLines(testEnv, token)).toContain('keep-line');
  });
});
