import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { fetchStationResource } from '../src/utils/station-resource.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchStationResource', () => {
  it('filters stations whose destination matches any keyword (string or array)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          stationRes: [
            { title: 'A', destination: 'AirportNToPanyuSquare,xxx' },
            { title: 'B', destination: ['AirportNStart', 'other'] },
            { title: 'C', destination: 'Other' },
            { title: 'D' },
          ],
        }),
      })),
    );

    const list = await fetchStationResource('https://cdn.example.com/a.json', [
      'AirportNToPanyuSquare',
      'AirportNStart',
    ]);
    expect(list.map((item) => item.title)).toEqual(['A', 'B']);
  });

  it('returns all stations when keywords are omitted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ stationRes: [{ title: 'A' }, { title: 'B' }] }),
      })),
    );
    const list = await fetchStationResource('https://cdn.example.com/a.json');
    expect(list).toHaveLength(2);
  });

  it('throws on HTTP error or invalid JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 503 })),
    );
    await expect(fetchStationResource('https://cdn.example.com/a.json')).rejects.toThrow('503');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => {
          throw new Error('bad json');
        },
      })),
    );
    await expect(fetchStationResource('https://cdn.example.com/a.json')).rejects.toThrow(
      'bad json',
    );
  });
});
