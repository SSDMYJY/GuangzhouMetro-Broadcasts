import type { DirectionDTO, DirectionRow, LineDTO, LineRow, StationRow } from './types';
import { parseDestinations } from './validation';

export const mapLine = (row: LineRow): LineDTO => ({
  id: row.id,
  category: row.category === 'intercity' ? 'intercity' : 'metro',
  num: row.num || '',
  emblem: row.emblem || '',
  unit: row.unit || '号线',
  tileEn: row.tile_en || '',
  nameZh: row.name_zh,
  nameEn: row.name_en || '',
  color: row.color || '#00629B',
  textColor: row.text_color || '#FFFFFF',
  path: row.path || '',
  to: row.status === 'live' && row.path ? row.path : undefined,
  status: row.status === 'upcoming' ? 'upcoming' : 'live',
  sortOrder: row.sort_order ?? 0,
  enabled: Boolean(row.enabled),
});

export const mapDirection = (row: DirectionRow): DirectionDTO => ({
  id: row.id,
  lineId: row.line_id,
  titleCn: row.title_cn,
  titleEn: row.title_en || '',
  section: row.section || '',
  styleType: row.style_type === 'intercity' ? 'intercity' : 'metro',
  customPath: row.custom_path || '',
  sortOrder: row.sort_order ?? 0,
  enabled: Boolean(row.enabled),
});

export const serializeStationItem = (row: StationRow, styleType: string) => ({
  id: row.id,
  title: row.title,
  subtitle: row.subtitle || '',
  destination: parseDestinations(row.destination),
  src:
    styleType === 'intercity'
      ? {
          approach: row.audio_url,
          arrived: row.arrived_audio_url || row.audio_url,
        }
      : row.audio_url,
});

export const getCatalogVersion = async (db: D1Database) => {
  const row = await db
    .prepare("SELECT value FROM app_meta WHERE key = 'catalog_version'")
    .first<{ value: string }>();
  return Number(row?.value || 1);
};

export const bumpCatalogVersion = (db: D1Database) =>
  db
    .prepare(
      "INSERT INTO app_meta (key, value) VALUES ('catalog_version', '2') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)",
    )
    .run();

export const getPublicCatalog = async (db: D1Database) => {
  const [lineResult, directionResult, version] = await Promise.all([
    db
      .prepare('SELECT * FROM lines WHERE enabled = 1 ORDER BY sort_order ASC, name_zh ASC')
      .all<LineRow>(),
    db
      .prepare('SELECT * FROM directions WHERE enabled = 1 ORDER BY sort_order ASC, created_at ASC')
      .all<DirectionRow>(),
    getCatalogVersion(db),
  ]);

  const directionsByLine: Record<string, DirectionDTO[]> = {};
  for (const row of directionResult.results || []) {
    const dto = mapDirection(row);
    if (!directionsByLine[dto.lineId]) directionsByLine[dto.lineId] = [];
    directionsByLine[dto.lineId].push(dto);
  }

  return {
    version,
    lines: (lineResult.results || []).map(mapLine),
    directions: directionsByLine,
  };
};

export const getAdminCatalog = async (db: D1Database) => {
  const [lineResult, directionResult, stationCountResult, version] = await Promise.all([
    db.prepare('SELECT * FROM lines ORDER BY sort_order ASC, name_zh ASC').all<LineRow>(),
    db
      .prepare('SELECT * FROM directions ORDER BY sort_order ASC, created_at ASC')
      .all<DirectionRow>(),
    db
      .prepare('SELECT direction_id, COUNT(*) AS count FROM station_items GROUP BY direction_id')
      .all<{ direction_id: string; count: number }>(),
    getCatalogVersion(db),
  ]);

  const stationCounts: Record<string, number> = {};
  for (const row of stationCountResult.results || []) {
    stationCounts[row.direction_id] = row.count;
  }

  const directionCounts: Record<string, number> = {};
  const directions = (directionResult.results || []).map((row) => {
    const dto = { ...mapDirection(row), stationCount: stationCounts[row.id] || 0 };
    directionCounts[dto.lineId] = (directionCounts[dto.lineId] || 0) + 1;
    return dto;
  });

  const lines = (lineResult.results || []).map((row) => ({
    ...mapLine(row),
    directionCount: directionCounts[row.id] || 0,
  }));

  const totalStations = Object.values(stationCounts).reduce((sum, count) => sum + count, 0);

  return {
    version,
    lines,
    directions,
    summary: {
      lines: lines.length,
      directions: directions.length,
      stations: totalStations,
    },
  };
};

export const getLineById = async (db: D1Database, id: string) =>
  db.prepare('SELECT * FROM lines WHERE id = ?').bind(id).first<LineRow>();

export const getDirectionById = async (db: D1Database, id: string) =>
  db.prepare('SELECT * FROM directions WHERE id = ?').bind(id).first<DirectionRow>();
