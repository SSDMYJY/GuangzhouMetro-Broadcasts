import type {
  DirectionDTO,
  DirectionRow,
  HomeNoticeDTO,
  HomeNoticeRow,
  LineDTO,
  LineRow,
  SiteDTO,
  SiteLineSummary,
  SiteRow,
  StationRow,
} from './types';
import { ValidationError, normalizeSiteNameKey, parseDestinations } from './validation';

export const resolveLineCodePrefix = (row: LineRow): string => {
  const explicit = String(row.num || row.emblem || '').trim();
  if (explicit) return explicit;
  const name = String(row.name_zh || '').trim();
  const digits = name.match(/\d+/)?.[0];
  if (digits) return digits;
  return name
    .replace(/(地铁|城际)?号线$/, '')
    .replace(/(地铁|城际|线)$/, '')
    .trim();
};

export const mapLine = (row: LineRow): LineDTO => ({
  id: row.id,
  category: row.category === 'intercity' ? 'intercity' : 'metro',
  num: row.num || '',
  codePrefix: resolveLineCodePrefix(row),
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

export const mapSite = (row: SiteRow): SiteDTO => ({
  id: row.id,
  nameZh: row.name_zh,
  nameEn: row.name_en || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const serializeStationItem = (row: StationRow, styleType: string) => ({
  id: row.id,
  title: row.title,
  subtitle: row.subtitle || '',
  destination: parseDestinations(row.destination),
  stationNo: row.station_no ?? null,
  siteId: row.site_id ?? null,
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
  const [lineResult, directionResult, stationCountResult, siteCountResult, version] =
    await Promise.all([
      db.prepare('SELECT * FROM lines ORDER BY sort_order ASC, name_zh ASC').all<LineRow>(),
      db
        .prepare('SELECT * FROM directions ORDER BY sort_order ASC, created_at ASC')
        .all<DirectionRow>(),
      db
        .prepare('SELECT direction_id, COUNT(*) AS count FROM station_items GROUP BY direction_id')
        .all<{ direction_id: string; count: number }>(),
      db.prepare('SELECT COUNT(*) AS count FROM sites').first<{ count: number }>(),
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
      sites: siteCountResult?.count ?? 0,
    },
  };
};

export const getLineById = async (db: D1Database, id: string) =>
  db.prepare('SELECT * FROM lines WHERE id = ?').bind(id).first<LineRow>();

export const getDirectionById = async (db: D1Database, id: string) =>
  db.prepare('SELECT * FROM directions WHERE id = ?').bind(id).first<DirectionRow>();

export const getSiteById = async (db: D1Database, id: string) =>
  db.prepare('SELECT * FROM sites WHERE id = ?').bind(id).first<SiteRow>();

export const getSiteNameMap = async (db: D1Database) => {
  const result = await db
    .prepare('SELECT id, name_zh FROM sites')
    .all<{ id: string; name_zh: string }>();
  return new Map((result.results || []).map((row) => [row.id, row.name_zh]));
};

export const getSiteDetailsMap = async (db: D1Database) => {
  const result = await db
    .prepare('SELECT id, name_zh, name_en FROM sites')
    .all<{ id: string; name_zh: string; name_en: string }>();
  return new Map(
    (result.results || []).map((row) => [
      row.id,
      { nameZh: row.name_zh, nameEn: row.name_en || '' },
    ]),
  );
};

const runStatements = async (db: D1Database, statements: D1PreparedStatement[], size = 80) => {
  for (let i = 0; i < statements.length; i += size) {
    await db.batch(statements.slice(i, i + size));
  }
};

export const ensureSitesForNames = async (
  db: D1Database,
  names: string[],
): Promise<Map<string, string>> => {
  const namesByKey = new Map<string, string>();
  for (const rawName of names) {
    const displayName = String(rawName || '').trim();
    const key = normalizeSiteNameKey(displayName);
    if (key && !namesByKey.has(key)) namesByKey.set(key, displayName);
  }
  if (!namesByKey.size) return new Map();

  const readExistingMap = async () => {
    const result = await db
      .prepare('SELECT id, name_key FROM sites')
      .all<{ id: string; name_key: string }>();
    return new Map((result.results || []).map((row) => [row.name_key, row.id]));
  };

  const existing = await readExistingMap();
  const missing = [...namesByKey.entries()].filter(([key]) => !existing.has(key));
  if (missing.length) {
    const now = new Date().toISOString();
    const statements = missing.map(([key, nameZh]) =>
      db
        .prepare(
          `INSERT INTO sites (id, name_zh, name_en, name_key, created_at, updated_at)
           VALUES (?, ?, '', ?, ?, ?) ON CONFLICT(name_key) DO NOTHING`,
        )
        .bind(crypto.randomUUID().replace(/-/g, '').slice(0, 24), nameZh, key, now, now),
    );
    await runStatements(db, statements);
  }

  const resolved = await readExistingMap();
  const output = new Map<string, string>();
  for (const key of namesByKey.keys()) {
    const id = resolved.get(key);
    if (id) output.set(key, id);
  }
  return output;
};

// siteId === undefined：按站名自动匹配/创建；null：不关联；字符串：绑定指定站点
export const resolveStationSiteIds = async (
  db: D1Database,
  items: Array<{ title: string; subtitle?: string; siteId?: string | null }>,
): Promise<Array<string | null>> => {
  const explicitIds = new Set<string>();
  for (const item of items) {
    if (typeof item.siteId === 'string') explicitIds.add(item.siteId);
  }
  if (explicitIds.size) {
    const result = await db.prepare('SELECT id FROM sites').all<{ id: string }>();
    const existingIds = new Set((result.results || []).map((row) => row.id));
    for (const id of explicitIds) {
      if (!existingIds.has(id)) throw new ValidationError('指定的关联站点不存在或已被删除');
    }
  }

  const autoItems = items.filter((item) => item.siteId === undefined);
  const autoNames = autoItems.map((item) => item.title);
  const autoMap = await ensureSitesForNames(db, autoNames);

  // 自动建站点时顺手补齐英文站名（仅补空值，不覆盖站点管理里已维护的英文名）
  const englishByKey = new Map<string, string>();
  for (const item of autoItems) {
    const key = normalizeSiteNameKey(item.title);
    const nameEn = String(item.subtitle || '').trim();
    if (key && nameEn && !englishByKey.has(key)) englishByKey.set(key, nameEn);
  }
  if (englishByKey.size) {
    const now = new Date().toISOString();
    await runStatements(
      db,
      [...englishByKey.entries()].map(([key, nameEn]) =>
        db
          .prepare(
            "UPDATE sites SET name_en = ?, updated_at = ? WHERE name_key = ? AND name_en = ''",
          )
          .bind(nameEn, now, key),
      ),
    );
  }

  return items.map((item) => {
    if (item.siteId === undefined) return autoMap.get(normalizeSiteNameKey(item.title)) ?? null;
    return item.siteId ?? null;
  });
};

export const getSiteLineNumberMap = async (db: D1Database, lineId: string) => {
  const result = await db
    .prepare('SELECT site_id, station_no FROM site_line_numbers WHERE line_id = ?')
    .bind(lineId)
    .all<{ site_id: string; station_no: number }>();
  return new Map((result.results || []).map((row) => [row.site_id, row.station_no]));
};

export const listAdminSites = async (db: D1Database): Promise<SiteDTO[]> => {
  const [siteResult, countResult, lineResult] = await Promise.all([
    db.prepare('SELECT * FROM sites ORDER BY name_zh ASC, id ASC').all<SiteRow>(),
    db
      .prepare(
        'SELECT site_id, COUNT(*) AS count FROM station_items WHERE site_id IS NOT NULL GROUP BY site_id',
      )
      .all<{ site_id: string; count: number }>(),
    db
      .prepare(
        `SELECT si.site_id AS site_id, l.id AS id, l.name_zh AS name_zh, l.num AS num,
                l.color AS color, l.category AS category, MIN(l.sort_order) AS line_order,
                MIN(sln.station_no) AS station_no
         FROM station_items si
         INNER JOIN directions d ON d.id = si.direction_id
         INNER JOIN lines l ON l.id = d.line_id
         LEFT JOIN site_line_numbers sln ON sln.site_id = si.site_id AND sln.line_id = l.id
         WHERE si.site_id IS NOT NULL
         GROUP BY si.site_id, l.id
         ORDER BY si.site_id ASC, line_order ASC, l.name_zh ASC`,
      )
      .all<{
        site_id: string;
        id: string;
        name_zh: string;
        num: string;
        color: string;
        category: string;
        station_no: number | null;
      }>(),
  ]);

  const counts = new Map((countResult.results || []).map((row) => [row.site_id, row.count]));
  const linesBySite = new Map<string, SiteLineSummary[]>();
  for (const row of lineResult.results || []) {
    const list = linesBySite.get(row.site_id) || [];
    list.push({
      id: row.id,
      nameZh: row.name_zh,
      num: row.num,
      color: row.color,
      category: row.category === 'intercity' ? 'intercity' : 'metro',
      stationNo: row.station_no ?? null,
    });
    linesBySite.set(row.site_id, list);
  }

  return (siteResult.results || []).map((row) => ({
    ...mapSite(row),
    itemCount: counts.get(row.id) || 0,
    lines: linesBySite.get(row.id) || [],
  }));
};

// ---------- 首页公告 ----------

export const DEFAULT_HOME_NOTICE: HomeNoticeDTO = {
  content: '',
  enabled: true,
  updatedAt: '',
};

export const getHomeNotice = async (db: D1Database): Promise<HomeNoticeDTO> => {
  const row = await db
    .prepare("SELECT * FROM home_notice WHERE id = 'default'")
    .first<HomeNoticeRow>();
  if (!row) return { ...DEFAULT_HOME_NOTICE };
  return {
    content: row.content || '',
    enabled: Boolean(row.enabled),
    updatedAt: row.updated_at || '',
  };
};

export const saveHomeNotice = async (
  db: D1Database,
  input: { content: string; enabled: number },
): Promise<HomeNoticeDTO> => {
  const updatedAt = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO home_notice (id, content, enabled, updated_at)
       VALUES ('default', ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET content = excluded.content, enabled = excluded.enabled, updated_at = excluded.updated_at`,
    )
    .bind(input.content, input.enabled, updatedAt)
    .run();
  return {
    content: input.content,
    enabled: Boolean(input.enabled),
    updatedAt,
  };
};
