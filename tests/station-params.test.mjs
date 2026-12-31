import { describe, expect, it } from 'vite-plus/test';
import {
  buildStationLocation,
  resolveStationParams,
  sanitizeStationParams,
} from '../src/utils/station-params.js';

const DEFAULT_PARAMS = {
  line: '3b4',
  key1: 'AirportNToPanyuSquare',
  key2: 'AirportNStart',
  towards: 'apn2pys',
};

describe('station-params', () => {
  it('builds router location with query instead of storage cache', () => {
    const loc = buildStationLocation('/stations/metro', {
      line: '1',
      towards: 'gzers',
      key1: 'GuangzhouEastRailwayStation',
      key2: 'XilangStart',
      ignored: 'x',
    });
    expect(loc.path).toBe('/stations/metro');
    expect(loc.query).toEqual({
      line: '1',
      towards: 'gzers',
      key1: 'GuangzhouEastRailwayStation',
      key2: 'XilangStart',
    });
  });

  it('merges valid query params over defaults and blocks unsafe path segments', () => {
    const merged = resolveStationParams(
      {
        line: '2',
        towards: '../../evil.json',
        key1: ['GuangzhouSouthRailwayStation', 'other'],
        isexpress: null,
      },
      DEFAULT_PARAMS,
    );
    expect(merged).toEqual({
      ...DEFAULT_PARAMS,
      line: '2',
      key1: 'GuangzhouSouthRailwayStation',
    });
    expect(sanitizeStationParams({ line: '../5', key1: 'A/B' })).toEqual({});
  });

  it('allows direction id in station query whitelist', () => {
    const loc = buildStationLocation('/stations/metro', {
      direction: 'dir-3b4-apn2hb',
      ignored: 'x',
    });
    expect(loc.query).toEqual({ direction: 'dir-3b4-apn2hb' });
    expect(resolveStationParams({ direction: 'dir-1-xl2gz' }, DEFAULT_PARAMS)).toEqual({
      ...DEFAULT_PARAMS,
      direction: 'dir-1-xl2gz',
    });
  });
});
