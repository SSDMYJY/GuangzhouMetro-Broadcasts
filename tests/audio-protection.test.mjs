import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import worker from '../worker/src/index.ts';
import {
  createAudioTicket,
  parseSafeAudioSourceUrl,
  verifyAudioTicket,
} from '../worker/src/audio.ts';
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

const seedProtectedStations = async (testEnv, styleType = 'metro') => {
  const loginRes = await callWorker(testEnv, '/api/admin/login', {
    method: 'POST',
    body: { password: 'test-admin-password' },
  });
  const adminToken = (await loginRes.json()).token;

  await callWorker(testEnv, '/api/admin/lines', {
    method: 'POST',
    token: adminToken,
    body: {
      id: 'line-audio',
      category: 'metro',
      num: '8',
      nameZh: '8号线',
      color: '#00853F',
      status: 'live',
      path: '/metro/8',
    },
  });
  const dirRes = await callWorker(testEnv, '/api/admin/directions', {
    method: 'POST',
    token: adminToken,
    body: { id: 'dir-audio', lineId: 'line-audio', titleCn: '起点——终点', styleType },
  });
  const direction = (await dirRes.json()).direction;

  await callWorker(testEnv, `/api/admin/directions/${direction.id}/stations/batch`, {
    method: 'PUT',
    token: adminToken,
    body: {
      items: [
        {
          title: '加密站',
          audioUrl: 'https://origin.example.com/private/approach-secret.mp3',
          arrivedAudioUrl: 'https://origin.example.com/private/arrived-secret.mp3',
        },
      ],
    },
  });

  const listRes = await callWorker(testEnv, `/api/public/directions/${direction.id}/stations`);
  const listBody = await listRes.json();
  return {
    direction,
    item: listBody.stationRes[0],
    listRes,
    listText: JSON.stringify(listBody),
  };
};

describe('audio ticket encryption and protected streaming', () => {
  it('encrypts ticket payloads and rejects tampering, wrong secrets and expiry', async () => {
    const env = { AUDIO_SIGNING_SECRET: 'dedicated-audio-secret' };
    const token = await createAudioTicket(env, {
      itemId: 'station-123',
      kind: 'arrived',
      nowMs: 1_800_000_000_000,
      ttlSeconds: 60,
    });

    expect(token).not.toContain('station-123');
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    await expect(verifyAudioTicket(env, token, 1_800_000_000_000)).resolves.toEqual({
      itemId: 'station-123',
      kind: 'arrived',
      exp: 1_800_000_060,
    });

    const lastChar = token.at(-1);
    const tampered = `${token.slice(0, -1)}${lastChar === 'A' ? 'B' : 'A'}`;
    await expect(verifyAudioTicket(env, tampered, 1_800_000_000_000)).resolves.toBeNull();
    await expect(
      verifyAudioTicket({ AUDIO_SIGNING_SECRET: 'other-secret' }, token, 1_800_000_000_000),
    ).resolves.toBeNull();
    await expect(verifyAudioTicket(env, token, 1_800_000_061_000)).resolves.toBeNull();
  });

  it('rejects non-http and private or metadata source addresses', () => {
    expect(parseSafeAudioSourceUrl('https://cdn.example.com/a.mp3')?.hostname).toBe(
      'cdn.example.com',
    );
    for (const unsafe of [
      'file:///etc/passwd',
      'http://localhost/a.mp3',
      'http://127.0.0.1/a.mp3',
      'http://2130706433/a.mp3',
      'http://10.0.0.1/a.mp3',
      'http://172.16.0.1/a.mp3',
      'http://192.168.1.1/a.mp3',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]/a.mp3',
      'http://metadata.google.internal/a.mp3',
    ]) {
      expect(parseSafeAudioSourceUrl(unsafe)).toBeNull();
    }
  });
});

describe('protected audio Worker endpoints', () => {
  let testEnv;

  beforeEach(async () => {
    testEnv = await createTestWorkerEnv();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await testEnv.dispose();
  });

  it('exposes only encrypted proxy URLs and streams Range requests without leaking origin URL', async () => {
    const { item, listRes, listText } = await seedProtectedStations(testEnv, 'intercity');
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get('cache-control')).toContain('no-store');
    expect(listText).not.toContain('origin.example.com');
    expect(listText).not.toContain('secret.mp3');
    expect(item.src.approach).toMatch(/^\/api\/public\/audio\//);
    expect(item.src.arrived).toMatch(/^\/api\/public\/audio\//);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response('partial-audio-bytes', {
          status: 206,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Content-Range': 'bytes 0-17/1000',
            'Accept-Ranges': 'bytes',
            Location: 'https://origin.example.com/should-not-leak.mp3',
          },
        }),
    );

    const streamRes = await callWorker(testEnv, item.src.approach, {
      headers: { Range: 'bytes=0-17' },
    });
    expect(streamRes.status).toBe(206);
    expect(await streamRes.text()).toBe('partial-audio-bytes');
    expect(streamRes.headers.get('content-type')).toBe('audio/mpeg');
    expect(streamRes.headers.get('content-range')).toBe('bytes 0-17/1000');
    expect(streamRes.headers.get('location')).toBeNull();
    expect(streamRes.headers.get('cache-control')).toContain('private');

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(
      'https://origin.example.com/private/approach-secret.mp3',
    );
    const init = fetchSpy.mock.calls[0][1];
    expect(init.redirect).toBe('manual');
    expect(init.headers.get('Range')).toBe('bytes=0-17');

    const arrivedRes = await callWorker(testEnv, item.src.arrived);
    expect(arrivedRes.status).toBe(206);
    expect(fetchSpy.mock.calls[1][0]).toBe('https://origin.example.com/private/arrived-secret.mp3');
  });

  it('rejects tampered or expired tickets and disabled directions without fetching upstream', async () => {
    const { item, direction } = await seedProtectedStations(testEnv);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const tokenPart = item.src.split('/').pop();
    const replacement = tokenPart.at(-1) === 'A' ? 'B' : 'A';
    const tampered = `/api/public/audio/${tokenPart.slice(0, -1)}${replacement}`;
    expect((await callWorker(testEnv, tampered)).status).toBe(403);

    const expiredToken = await createAudioTicket(testEnv.env, {
      itemId: item.id,
      kind: 'approach',
      ttlSeconds: -10,
    });
    expect((await callWorker(testEnv, `/api/public/audio/${expiredToken}`)).status).toBe(403);

    await testEnv.db
      .prepare('UPDATE directions SET enabled = 0 WHERE id = ?')
      .bind(direction.id)
      .run();
    expect((await callWorker(testEnv, item.src)).status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('follows safe redirects server-side and blocks redirects to private networks', async () => {
    const { item, listRes } = await seedProtectedStations(testEnv);
    expect(listRes.status).toBe(200);

    const safeFetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { Location: 'https://cdn2.example.com/moved.mp3' },
        }),
      )
      .mockResolvedValueOnce(
        new Response('moved-audio', {
          status: 200,
          headers: { 'Content-Type': 'audio/mp4' },
        }),
      );
    const movedRes = await callWorker(testEnv, item.src);
    expect(movedRes.status).toBe(200);
    expect(await movedRes.text()).toBe('moved-audio');
    expect(movedRes.headers.get('location')).toBeNull();
    expect(safeFetch.mock.calls[1][0]).toBe('https://cdn2.example.com/moved.mp3');

    vi.restoreAllMocks();
    const ssrfFetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: 'http://127.0.0.1/internal.mp3' },
      }),
    );
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const blockedRes = await callWorker(testEnv, item.src);
    expect(blockedRes.status).toBe(502);
    expect(await blockedRes.text()).not.toContain('127.0.0.1');
    expect(ssrfFetch).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });
});
