import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  createSession,
  deleteSessionToken,
  extractBearerToken,
  isLoginRateLimited,
  recordFailedLogin,
  resetLoginRateLimit,
  verifyPassword,
  verifySessionToken,
} from './auth';
import {
  createAudioPlaybackPath,
  fetchUpstreamAudio,
  isAudioStreamRateLimited,
  verifyAudioTicket,
} from './audio';
import {
  bumpCatalogVersion,
  getAdminCatalog,
  getDirectionById,
  getHomeNotice,
  getLineById,
  getPublicCatalog,
  getSiteById,
  getSiteNameMap,
  listAdminSites,
  mapDirection,
  mapLine,
  mapSite,
  resolveStationSiteIds,
  saveHomeNotice,
  serializeStationItem,
} from './db';
import type { DirectionRow, Env, LineRow, SiteRow, StationRow } from './types';
import {
  ValidationError,
  isValidId,
  parseDestinations,
  validateDirectionInput,
  validateLineInput,
  validateNoticeInput,
  validateSiteInput,
  validateStationBatch,
  validateStationInput,
} from './validation';

type AppEnv = { Bindings: Env };
type AppContext = Context<AppEnv>;

const SESSION_MAX_AGE_DAYS = 7;

const getClientIp = (c: AppContext) => c.req.header('CF-Connecting-IP') || 'local';

const isLoopbackHost = (hostname: string) =>
  hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';

const isAllowedOrigin = (origin: string, requestUrl: string, env: Env) => {
  try {
    const originUrl = new URL(origin);
    const reqUrl = new URL(requestUrl);
    if (originUrl.host === reqUrl.host) return true;
    if (isLoopbackHost(originUrl.hostname) && isLoopbackHost(reqUrl.hostname)) return true;
    const extra = (env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    return extra.includes(origin);
  } catch {
    return false;
  }
};

const readJson = async (c: AppContext) => {
  try {
    return await c.req.json();
  } catch {
    throw new ValidationError('请求体不是有效的 JSON');
  }
};

const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 24);

const runInChunks = async (db: D1Database, statements: D1PreparedStatement[], size = 80) => {
  for (let i = 0; i < statements.length; i += size) {
    await db.batch(statements.slice(i, i + size));
  }
};

const resolveUniqueId = async (
  db: D1Database,
  table: 'lines' | 'directions' | 'sites',
  requested: unknown,
): Promise<string> => {
  if (requested !== undefined && requested !== null && requested !== '') {
    if (typeof requested !== 'string' || !isValidId(requested)) {
      throw new ValidationError('ID 只能包含字母、数字、-、_（最长 80 位）');
    }
    const existing = await db
      .prepare(`SELECT id FROM ${table} WHERE id = ?`)
      .bind(requested)
      .first<{ id: string }>();
    if (existing) throw new ValidationError('该 ID 已存在，请更换一个 ID');
    return requested;
  }
  return newId();
};

const fetchStationsPayload = async (db: D1Database, direction: DirectionRow) => {
  const result = await db
    .prepare(
      'SELECT * FROM station_items WHERE direction_id = ? ORDER BY sort_order ASC, created_at ASC',
    )
    .bind(direction.id)
    .all<StationRow>();
  return (result.results || []).map((row) => serializeStationItem(row, direction.style_type));
};

const toAdminStationItems = async (db: D1Database, direction: DirectionRow) => {
  const items = await fetchStationsPayload(db, direction);
  const styleType = direction.style_type;
  const siteNames = await getSiteNameMap(db);
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    subtitle: item.subtitle,
    destination: item.destination,
    siteId: item.siteId,
    siteName: item.siteId ? siteNames.get(item.siteId) || '' : '',
    audioUrl:
      styleType === 'intercity'
        ? (item.src as { approach: string }).approach
        : (item.src as string),
    arrivedAudioUrl: styleType === 'intercity' ? (item.src as { arrived: string }).arrived : '',
  }));
};

const assertSiteNameUnique = async (db: D1Database, nameKey: string, excludeId?: string) => {
  const existing = await db
    .prepare('SELECT id FROM sites WHERE name_key = ?')
    .bind(nameKey)
    .first<{ id: string }>();
  if (existing && existing.id !== excludeId) {
    throw new ValidationError('同名站点已存在，请直接关联现有站点或使用合并功能');
  }
};

const fetchProtectedStationsPayload = async (
  env: Env,
  direction: DirectionRow,
  keywords: string[] = [],
) => {
  const result = await env.DB.prepare(
    'SELECT * FROM station_items WHERE direction_id = ? ORDER BY sort_order ASC, created_at ASC',
  )
    .bind(direction.id)
    .all<StationRow>();

  const isIntercity = direction.style_type === 'intercity';
  const items = await Promise.all(
    (result.results || []).map(async (row) => {
      const approach = row.audio_url ? await createAudioPlaybackPath(env, row.id, 'approach') : '';
      const hasArrivedSource = Boolean(row.arrived_audio_url || row.audio_url);
      const arrived =
        isIntercity && hasArrivedSource
          ? await createAudioPlaybackPath(env, row.id, 'arrived')
          : '';

      return {
        id: row.id,
        title: row.title,
        subtitle: row.subtitle || '',
        destination: parseDestinations(row.destination),
        siteId: row.site_id ?? null,
        src: isIntercity ? { approach, arrived: arrived || approach } : approach,
      };
    }),
  );

  if (!keywords.length) return items;
  return items.filter((item) =>
    keywords.some((keyword) => item.destination.some((dest) => dest.includes(keyword))),
  );
};

export const getPublicDirectionStations = async (
  env: Env,
  directionId: string,
  keywords: string[] = [],
) => {
  const direction = await env.DB.prepare('SELECT * FROM directions WHERE id = ? AND enabled = 1')
    .bind(directionId)
    .first<DirectionRow>();
  if (!direction) return null;
  const stationRes = await fetchProtectedStationsPayload(env, direction, keywords);
  return { direction: mapDirection(direction), stationRes };
};

export const createApiApp = () => {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff');
    await next();
  });

  // 跨域与同源保护：管理接口拦截外站 Origin，公开接口仅对配置的 ALLOWED_ORIGINS 开放 CORS
  app.use('*', async (c, next) => {
    const origin = c.req.header('Origin');
    if (
      origin &&
      isAllowedOrigin(origin, c.req.url, c.env) &&
      c.req.path.startsWith('/api/public/')
    ) {
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Vary', 'Origin');
      if (c.req.method === 'OPTIONS') {
        c.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
        c.header('Access-Control-Max-Age', '86400');
        return new Response(null, { status: 204 });
      }
    }

    if (c.req.path.startsWith('/api/admin/') && origin) {
      if (!isAllowedOrigin(origin, c.req.url, c.env)) {
        return c.json({ error: '不允许跨站调用后台接口' }, 403);
      }
    }
    await next();
  });

  app.use('/api/admin/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex, nofollow');
    await next();
  });

  // ---------- 公开接口 ----------

  app.get('/api/public/catalog', async (c) => {
    const [catalog, notice] = await Promise.all([
      getPublicCatalog(c.env.DB),
      getHomeNotice(c.env.DB),
    ]);
    c.header('Cache-Control', 'public, max-age=30, s-maxage=60');
    return c.json({ ...catalog, notice });
  });

  app.get('/api/public/directions/:id/stations', async (c) => {
    const keywords = [c.req.query('key1'), c.req.query('key2')]
      .filter((item): item is string => Boolean(item && item.trim()))
      .map((item) => item.trim());
    const payload = await getPublicDirectionStations(c.env, c.req.param('id'), keywords);
    if (!payload) return c.json({ error: '方向不存在或未启用' }, 404);

    // 响应内包含按时间加密的播放票据，不进入共享 CDN 缓存
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex, nofollow');
    return c.json(payload);
  });

  // 凭 AES-GCM 加密票据代理音频流：源 URL 仅保存在 D1，绝不下发给浏览器
  app.on(['GET', 'HEAD'], '/api/public/audio/:token', async (c) => {
    if (isAudioStreamRateLimited(getClientIp(c))) {
      return c.json({ error: '请求过于频繁，请稍后再试' }, 429);
    }

    const ticket = await verifyAudioTicket(c.env, c.req.param('token'));
    if (!ticket) {
      c.header('Cache-Control', 'no-store');
      return c.json({ error: '播放凭证无效或已过期，请刷新页面后重试' }, 403);
    }

    const row = await c.env.DB.prepare(
      `SELECT s.id, s.audio_url, s.arrived_audio_url
       FROM station_items s
       INNER JOIN directions d ON d.id = s.direction_id
       WHERE s.id = ? AND d.enabled = 1`,
    )
      .bind(ticket.itemId)
      .first<{ id: string; audio_url: string; arrived_audio_url: string }>();
    const sourceUrl =
      ticket.kind === 'arrived' ? row?.arrived_audio_url || row?.audio_url : row?.audio_url;
    if (!row || !sourceUrl) {
      c.header('Cache-Control', 'no-store');
      return c.json({ error: '音频不存在或未启用' }, 404);
    }

    let upstream: Response;
    try {
      upstream = await fetchUpstreamAudio(sourceUrl, c.req.raw);
    } catch (error) {
      console.warn('Audio upstream fetch failed:', error instanceof Error ? error.message : error);
      c.header('Cache-Control', 'no-store');
      return c.json({ error: '音频源暂时不可用' }, 502);
    }

    const upstreamType = upstream.headers.get('content-type') || '';
    if (
      upstream.ok &&
      upstream.status !== 204 &&
      (upstreamType.includes('text/html') || upstreamType.includes('application/json'))
    ) {
      await upstream.body?.cancel().catch(() => {});
      c.header('Cache-Control', 'no-store');
      return c.json({ error: '音频源返回的内容不是音频' }, 502);
    }

    if (![200, 206, 304, 416].includes(upstream.status)) {
      await upstream.body?.cancel().catch(() => {});
      c.header('Cache-Control', 'no-store');
      return c.json({ error: '音频源返回异常状态' }, 502);
    }

    const headers = new Headers();
    for (const name of [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag',
      'last-modified',
    ]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (!headers.has('content-type')) headers.set('Content-Type', 'audio/mpeg');
    const remainingSeconds = Math.max(0, Math.min(60, ticket.exp - Math.floor(Date.now() / 1000)));
    headers.set('Cache-Control', `private, max-age=${remainingSeconds}`);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Robots-Tag', 'noindex, nofollow');

    return new Response(upstream.body, {
      status: upstream.status,
      headers,
    });
  });

  // ---------- 认证 ----------

  app.post('/api/admin/login', async (c) => {
    const expectedPassword = (c.env.ADMIN_PASSWORD || '').trim();
    if (!expectedPassword) {
      return c.json({ error: '后台管理密码尚未配置，请先设置 ADMIN_PASSWORD 密钥' }, 503);
    }
    const ip = getClientIp(c);
    if (isLoginRateLimited(ip)) {
      return c.json({ error: '尝试次数过多，请 1 分钟后再试' }, 429);
    }
    const body = (await readJson(c)) as { password?: unknown };
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password || !(await verifyPassword(password, expectedPassword))) {
      recordFailedLogin(ip);
      return c.json({ error: '管理密码不正确' }, 401);
    }
    resetLoginRateLimit(ip);
    const session = await createSession(c.env.DB);
    return c.json({ ...session, maxAgeDays: SESSION_MAX_AGE_DAYS });
  });

  app.post('/api/admin/logout', async (c) => {
    const token = extractBearerToken(c.req.header('Authorization') || null);
    await deleteSessionToken(c.env.DB, token);
    return c.json({ ok: true });
  });

  // 其余 /api/admin/* 均需有效会话 Token
  app.use('/api/admin/*', async (c, next) => {
    const token = extractBearerToken(c.req.header('Authorization') || null);
    if (!token || !(await verifySessionToken(c.env.DB, token))) {
      return c.json({ error: '未登录或登录已过期' }, 401);
    }
    await next();
  });

  // ---------- 首页公告设置 ----------

  app.get('/api/admin/notice', async (c) => {
    return c.json({ notice: await getHomeNotice(c.env.DB) });
  });

  app.put('/api/admin/notice', async (c) => {
    const input = validateNoticeInput(await readJson(c));
    const notice = await saveHomeNotice(c.env.DB, input);
    await bumpCatalogVersion(c.env.DB);
    return c.json({ notice });
  });

  app.get('/api/admin/session', async (c) => c.json({ ok: true }));

  app.get('/api/admin/catalog', async (c) => {
    return c.json(await getAdminCatalog(c.env.DB));
  });

  // ---------- 线路管理 ----------

  app.post('/api/admin/lines', async (c) => {
    const body = await readJson(c);
    const input = validateLineInput(body);
    const id = await resolveUniqueId(c.env.DB, 'lines', (body as { id?: unknown })?.id);
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO lines (id, category, num, emblem, unit, tile_en, name_zh, name_en, color, text_color, path, status, sort_order, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        input.category,
        input.num,
        input.emblem,
        input.unit,
        input.tileEn,
        input.nameZh,
        input.nameEn,
        input.color,
        input.textColor,
        input.path,
        input.status,
        input.sortOrder,
        input.enabled,
        now,
        now,
      )
      .run();
    await bumpCatalogVersion(c.env.DB);
    const row = await getLineById(c.env.DB, id);
    return c.json({ line: mapLine(row!) }, 201);
  });

  app.put('/api/admin/lines/order', async (c) => {
    const body = (await readJson(c)) as { ids?: unknown };
    if (!Array.isArray(body?.ids) || body.ids.length > 500) {
      throw new ValidationError('排序参数需为 ids 数组');
    }
    const statements: D1PreparedStatement[] = [];
    body.ids.forEach((id, index) => {
      if (typeof id === 'string' && isValidId(id)) {
        statements.push(
          c.env.DB.prepare('UPDATE lines SET sort_order = ? WHERE id = ?').bind(index, id),
        );
      }
    });
    if (statements.length) await runInChunks(c.env.DB, statements);
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true });
  });

  app.put('/api/admin/lines/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await getLineById(c.env.DB, id);
    if (!existing) return c.json({ error: '线路不存在' }, 404);
    const input = validateLineInput(await readJson(c));
    await c.env.DB.prepare(
      `UPDATE lines SET category = ?, num = ?, emblem = ?, unit = ?, tile_en = ?, name_zh = ?, name_en = ?, color = ?, text_color = ?, path = ?, status = ?, sort_order = ?, enabled = ?, updated_at = ?
       WHERE id = ?`,
    )
      .bind(
        input.category,
        input.num,
        input.emblem,
        input.unit,
        input.tileEn,
        input.nameZh,
        input.nameEn,
        input.color,
        input.textColor,
        input.path,
        input.status,
        input.sortOrder,
        input.enabled,
        new Date().toISOString(),
        id,
      )
      .run();
    await bumpCatalogVersion(c.env.DB);
    const row = await getLineById(c.env.DB, id);
    return c.json({ line: mapLine(row!) });
  });

  app.delete('/api/admin/lines/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await getLineById(c.env.DB, id);
    if (!existing) return c.json({ error: '线路不存在' }, 404);
    await c.env.DB.batch([
      c.env.DB.prepare(
        'DELETE FROM station_items WHERE direction_id IN (SELECT id FROM directions WHERE line_id = ?)',
      ).bind(id),
      c.env.DB.prepare('DELETE FROM directions WHERE line_id = ?').bind(id),
      c.env.DB.prepare('DELETE FROM lines WHERE id = ?').bind(id),
    ]);
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true });
  });

  // ---------- 方向管理 ----------

  app.post('/api/admin/directions', async (c) => {
    const body = await readJson(c);
    const input = validateDirectionInput(body);
    if (!(await getLineById(c.env.DB, input.lineId))) {
      return c.json({ error: '所属线路不存在' }, 404);
    }
    const id = await resolveUniqueId(c.env.DB, 'directions', (body as { id?: unknown })?.id);
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO directions (id, line_id, title_cn, title_en, section, style_type, custom_path, sort_order, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        input.lineId,
        input.titleCn,
        input.titleEn,
        input.section,
        input.styleType,
        input.customPath,
        input.sortOrder,
        input.enabled,
        now,
        now,
      )
      .run();
    await bumpCatalogVersion(c.env.DB);
    const row = await getDirectionById(c.env.DB, id);
    return c.json({ direction: mapDirection(row!) }, 201);
  });

  app.put('/api/admin/directions/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await getDirectionById(c.env.DB, id);
    if (!existing) return c.json({ error: '方向不存在' }, 404);
    const input = validateDirectionInput(await readJson(c));
    if (!(await getLineById(c.env.DB, input.lineId))) {
      return c.json({ error: '所属线路不存在' }, 404);
    }
    await c.env.DB.prepare(
      `UPDATE directions SET line_id = ?, title_cn = ?, title_en = ?, section = ?, style_type = ?, custom_path = ?, sort_order = ?, enabled = ?, updated_at = ?
       WHERE id = ?`,
    )
      .bind(
        input.lineId,
        input.titleCn,
        input.titleEn,
        input.section,
        input.styleType,
        input.customPath,
        input.sortOrder,
        input.enabled,
        new Date().toISOString(),
        id,
      )
      .run();
    await bumpCatalogVersion(c.env.DB);
    const row = await getDirectionById(c.env.DB, id);
    return c.json({ direction: mapDirection(row!) });
  });

  app.delete('/api/admin/directions/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await getDirectionById(c.env.DB, id);
    if (!existing) return c.json({ error: '方向不存在' }, 404);
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM station_items WHERE direction_id = ?').bind(id),
      c.env.DB.prepare('DELETE FROM directions WHERE id = ?').bind(id),
    ]);
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true });
  });

  // ---------- 全局站点管理（跨线路换乘识别） ----------

  app.get('/api/admin/sites', async (c) => {
    const keyword = (c.req.query('keyword') || '').trim().toLowerCase();
    const lineId = (c.req.query('lineId') || '').trim();
    let items = await listAdminSites(c.env.DB);
    if (keyword) {
      items = items.filter(
        (item) =>
          item.nameZh.toLowerCase().includes(keyword) ||
          item.nameEn.toLowerCase().includes(keyword),
      );
    }
    if (lineId)
      items = items.filter((item) => (item.lines || []).some((line) => line.id === lineId));
    return c.json({ items });
  });

  app.post('/api/admin/sites', async (c) => {
    const body = await readJson(c);
    const input = validateSiteInput(body);
    await assertSiteNameUnique(c.env.DB, input.nameKey);
    const id = await resolveUniqueId(
      c.env.DB,
      'sites',
      (body as { id?: unknown } | null)?.id ?? input.id,
    );
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO sites (id, name_zh, name_en, name_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, input.nameZh, input.nameEn, input.nameKey, now, now)
      .run();
    await bumpCatalogVersion(c.env.DB);
    const row = await getSiteById(c.env.DB, id);
    return c.json({ site: mapSite(row!) }, 201);
  });

  // 批量补建当前未关联报站条目的站点；放在 /sites/:id 类路由之前不影响，Hono 按段匹配
  app.post('/api/admin/sites/sync', async (c) => {
    const result = await c.env.DB.prepare(
      'SELECT id, title FROM station_items WHERE site_id IS NULL ORDER BY sort_order ASC',
    ).all<{ id: string; title: string }>();
    const rows = result.results || [];
    if (!rows.length) return c.json({ ok: true, linked: 0 });

    const autoMap = await resolveStationSiteIds(
      c.env.DB,
      rows.map((row) => ({ title: row.title, siteId: undefined })),
    );
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [];
    rows.forEach((row, index) => {
      const siteId = autoMap[index];
      if (siteId) {
        statements.push(
          c.env.DB.prepare(
            'UPDATE station_items SET site_id = ?, updated_at = ? WHERE id = ? AND site_id IS NULL',
          ).bind(siteId, now, row.id),
        );
      }
    });
    if (statements.length) await runInChunks(c.env.DB, statements);
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true, linked: statements.length });
  });

  app.get('/api/admin/sites/:id', async (c) => {
    const id = c.req.param('id');
    const site = await getSiteById(c.env.DB, id);
    if (!site) return c.json({ error: '站点不存在' }, 404);
    const result = await c.env.DB.prepare(
      `SELECT si.id, si.title, si.subtitle, si.site_id, si.direction_id,
              d.title_cn AS direction_title, d.section AS direction_section,
              l.id AS line_id, l.name_zh AS line_name, l.color AS line_color, l.category AS line_category
       FROM station_items si
       INNER JOIN directions d ON d.id = si.direction_id
       INNER JOIN lines l ON l.id = d.line_id
       WHERE si.site_id = ?
       ORDER BY l.sort_order ASC, d.sort_order ASC, si.sort_order ASC`,
    )
      .bind(id)
      .all<{
        id: string;
        title: string;
        subtitle: string;
        site_id: string | null;
        direction_id: string;
        direction_title: string;
        direction_section: string;
        line_id: string;
        line_name: string;
        line_color: string;
        line_category: string;
      }>();
    return c.json({
      site: mapSite(site),
      items: (result.results || []).map((row) => ({
        id: row.id,
        title: row.title,
        subtitle: row.subtitle,
        siteId: row.site_id,
        directionId: row.direction_id,
        directionTitle: row.direction_title,
        directionSection: row.direction_section,
        lineId: row.line_id,
        lineName: row.line_name,
        lineColor: row.line_color,
        lineCategory: row.line_category === 'intercity' ? 'intercity' : 'metro',
      })),
    });
  });

  app.put('/api/admin/sites/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await getSiteById(c.env.DB, id);
    if (!existing) return c.json({ error: '站点不存在' }, 404);
    const input = validateSiteInput(await readJson(c));
    await assertSiteNameUnique(c.env.DB, input.nameKey, id);
    await c.env.DB.prepare(
      'UPDATE sites SET name_zh = ?, name_en = ?, name_key = ?, updated_at = ? WHERE id = ?',
    )
      .bind(input.nameZh, input.nameEn, input.nameKey, new Date().toISOString(), id)
      .run();
    await bumpCatalogVersion(c.env.DB);
    const row = await getSiteById(c.env.DB, id);
    return c.json({ site: mapSite(row!) });
  });

  app.delete('/api/admin/sites/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await getSiteById(c.env.DB, id);
    if (!existing) return c.json({ error: '站点不存在' }, 404);
    const now = new Date().toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare(
        'UPDATE station_items SET site_id = NULL, updated_at = ? WHERE site_id = ?',
      ).bind(now, id),
      c.env.DB.prepare('DELETE FROM sites WHERE id = ?').bind(id),
    ]);
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true });
  });

  app.post('/api/admin/sites/:id/merge', async (c) => {
    const sourceId = c.req.param('id');
    const source = await getSiteById(c.env.DB, sourceId);
    if (!source) return c.json({ error: '源站点不存在' }, 404);
    const body = (await readJson(c)) as { targetSiteId?: unknown };
    const targetId = typeof body?.targetSiteId === 'string' ? body.targetSiteId.trim() : '';
    if (!targetId || targetId === sourceId) {
      throw new ValidationError('请选择另一个目标站点进行合并');
    }
    const target = await getSiteById(c.env.DB, targetId);
    if (!target) return c.json({ error: '目标站点不存在' }, 404);

    const countRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS count FROM station_items WHERE site_id = ?',
    )
      .bind(sourceId)
      .first<{ count: number }>();
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        'UPDATE station_items SET site_id = ?, updated_at = ? WHERE site_id = ?',
      ).bind(targetId, now, sourceId),
    ];
    if (!target.name_en && source.name_en) {
      statements.push(
        c.env.DB.prepare('UPDATE sites SET name_en = ?, updated_at = ? WHERE id = ?').bind(
          source.name_en,
          now,
          targetId,
        ),
      );
    }
    statements.push(c.env.DB.prepare('DELETE FROM sites WHERE id = ?').bind(sourceId));
    await c.env.DB.batch(statements);
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true, moved: countRow?.count || 0 });
  });

  // ---------- 车站与音频管理 ----------

  app.get('/api/admin/directions/:directionId/stations', async (c) => {
    const direction = await getDirectionById(c.env.DB, c.req.param('directionId'));
    if (!direction) return c.json({ error: '方向不存在' }, 404);
    return c.json({
      direction: mapDirection(direction),
      items: await toAdminStationItems(c.env.DB, direction),
    });
  });

  app.post('/api/admin/directions/:directionId/stations', async (c) => {
    const directionId = c.req.param('directionId');
    if (!(await getDirectionById(c.env.DB, directionId))) {
      return c.json({ error: '方向不存在' }, 404);
    }
    const input = validateStationInput(await readJson(c));
    const [siteId] = await resolveStationSiteIds(c.env.DB, [input]);
    const id = newId();
    const now = new Date().toISOString();
    const countRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS count FROM station_items WHERE direction_id = ?',
    )
      .bind(directionId)
      .first<{ count: number }>();
    await c.env.DB.prepare(
      `INSERT INTO station_items (id, direction_id, title, subtitle, destination, audio_url, arrived_audio_url, sort_order, site_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        directionId,
        input.title,
        input.subtitle,
        JSON.stringify(input.destination),
        input.audioUrl,
        input.arrivedAudioUrl,
        countRow?.count || 0,
        siteId ?? null,
        now,
        now,
      )
      .run();
    await bumpCatalogVersion(c.env.DB);
    return c.json({ id, siteId: siteId ?? null }, 201);
  });

  app.put('/api/admin/directions/:directionId/stations/batch', async (c) => {
    const directionId = c.req.param('directionId');
    const direction = await getDirectionById(c.env.DB, directionId);
    if (!direction) return c.json({ error: '方向不存在' }, 404);
    const items = validateStationBatch(await readJson(c));
    const siteIds = await resolveStationSiteIds(c.env.DB, items);
    const existingResult = await c.env.DB.prepare(
      'SELECT id FROM station_items WHERE direction_id = ?',
    )
      .bind(directionId)
      .all<{ id: string }>();
    const existingIds = new Set((existingResult.results || []).map((row) => row.id));
    const keepIds = new Set<string>();
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [];

    items.forEach((item, index) => {
      const destinationJson = JSON.stringify(item.destination);
      const siteId = siteIds[index] ?? null;
      if (item.id && existingIds.has(item.id)) {
        keepIds.add(item.id);
        statements.push(
          c.env.DB.prepare(
            `UPDATE station_items SET title = ?, subtitle = ?, destination = ?, audio_url = ?, arrived_audio_url = ?, sort_order = ?, site_id = ?, updated_at = ?
             WHERE id = ? AND direction_id = ?`,
          ).bind(
            item.title,
            item.subtitle,
            destinationJson,
            item.audioUrl,
            item.arrivedAudioUrl,
            index,
            siteId,
            now,
            item.id!,
            directionId,
          ),
        );
      } else {
        const insertId = newId();
        keepIds.add(insertId);
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO station_items (id, direction_id, title, subtitle, destination, audio_url, arrived_audio_url, sort_order, site_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            insertId,
            directionId,
            item.title,
            item.subtitle,
            destinationJson,
            item.audioUrl,
            item.arrivedAudioUrl,
            index,
            siteId,
            now,
            now,
          ),
        );
      }
    });

    for (const existingId of existingIds) {
      if (!keepIds.has(existingId)) {
        statements.push(
          c.env.DB.prepare('DELETE FROM station_items WHERE id = ? AND direction_id = ?').bind(
            existingId,
            directionId,
          ),
        );
      }
    }

    if (statements.length) await runInChunks(c.env.DB, statements);
    await bumpCatalogVersion(c.env.DB);

    const updatedDirection = (await getDirectionById(c.env.DB, directionId))!;
    return c.json({ items: await toAdminStationItems(c.env.DB, updatedDirection) });
  });

  app.put('/api/admin/station-items/:id/site', async (c) => {
    const id = c.req.param('id');
    const existing = await c.env.DB.prepare('SELECT id FROM station_items WHERE id = ?')
      .bind(id)
      .first<{ id: string }>();
    if (!existing) return c.json({ error: '车站记录不存在' }, 404);
    const body = await readJson(c);
    if (!body || typeof body !== 'object' || !('siteId' in body)) {
      throw new ValidationError('请提供 siteId 参数（站点 ID 或 null）');
    }
    const rawSiteId = (body as { siteId: unknown }).siteId;
    let siteId: string | null = null;
    if (rawSiteId === null || rawSiteId === '') {
      siteId = null;
    } else if (typeof rawSiteId === 'string' && isValidId(rawSiteId.trim())) {
      siteId = rawSiteId.trim();
    } else {
      throw new ValidationError('关联站点 ID 格式不正确');
    }
    if (siteId && !(await getSiteById(c.env.DB, siteId))) {
      throw new ValidationError('指定的关联站点不存在');
    }
    await c.env.DB.prepare('UPDATE station_items SET site_id = ?, updated_at = ? WHERE id = ?')
      .bind(siteId, new Date().toISOString(), id)
      .run();
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true, siteId });
  });

  app.put('/api/admin/stations/:id', async (c) => {
    const id = c.req.param('id');
    const existing = await c.env.DB.prepare('SELECT id FROM station_items WHERE id = ?')
      .bind(id)
      .first<{ id: string }>();
    if (!existing) return c.json({ error: '车站记录不存在' }, 404);
    const input = validateStationInput(await readJson(c));
    const [siteId] = await resolveStationSiteIds(c.env.DB, [input]);
    await c.env.DB.prepare(
      `UPDATE station_items SET title = ?, subtitle = ?, destination = ?, audio_url = ?, arrived_audio_url = ?, site_id = ?, updated_at = ?
       WHERE id = ?`,
    )
      .bind(
        input.title,
        input.subtitle,
        JSON.stringify(input.destination),
        input.audioUrl,
        input.arrivedAudioUrl,
        siteId ?? null,
        new Date().toISOString(),
        id,
      )
      .run();
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true, siteId: siteId ?? null });
  });

  app.delete('/api/admin/stations/:id', async (c) => {
    await c.env.DB.prepare('DELETE FROM station_items WHERE id = ?').bind(c.req.param('id')).run();
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true });
  });

  app.post('/api/admin/directions/:directionId/copy-from', async (c) => {
    const targetId = c.req.param('directionId');
    const target = await getDirectionById(c.env.DB, targetId);
    if (!target) return c.json({ error: '目标方向不存在' }, 404);
    const body = (await readJson(c)) as { sourceDirectionId?: unknown; mode?: unknown };
    const sourceId = typeof body?.sourceDirectionId === 'string' ? body.sourceDirectionId : '';
    const source = await getDirectionById(c.env.DB, sourceId);
    if (!source) return c.json({ error: '来源方向不存在' }, 404);
    const mode = body?.mode === 'append' ? 'append' : 'replace';
    const sourceResult = await c.env.DB.prepare(
      'SELECT * FROM station_items WHERE direction_id = ? ORDER BY sort_order ASC, created_at ASC',
    )
      .bind(source.id)
      .all<StationRow>();
    const sourceRows = sourceResult.results || [];
    const resolvedSiteIds = await resolveStationSiteIds(
      c.env.DB,
      sourceRows.map((row) => ({
        title: row.title,
        siteId: row.site_id === null ? undefined : row.site_id,
      })),
    );

    const statements: D1PreparedStatement[] = [];
    let startOrder = 0;
    if (mode === 'replace') {
      statements.push(
        c.env.DB.prepare('DELETE FROM station_items WHERE direction_id = ?').bind(targetId),
      );
    } else {
      const maxRow = await c.env.DB.prepare(
        'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM station_items WHERE direction_id = ?',
      )
        .bind(targetId)
        .first<{ max_order: number }>();
      startOrder = (maxRow?.max_order ?? -1) + 1;
    }
    const now = new Date().toISOString();
    sourceRows.forEach((row, index) => {
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO station_items (id, direction_id, title, subtitle, destination, audio_url, arrived_audio_url, sort_order, site_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          newId(),
          targetId,
          row.title,
          row.subtitle,
          row.destination,
          row.audio_url,
          row.arrived_audio_url,
          startOrder + index,
          resolvedSiteIds[index] ?? null,
          now,
          now,
        ),
      );
    });

    if (statements.length) await runInChunks(c.env.DB, statements);
    await bumpCatalogVersion(c.env.DB);
    return c.json({ ok: true, copied: sourceRows.length });
  });

  app.post('/api/admin/import-json-url', async (c) => {
    const body = (await readJson(c)) as { url?: unknown };
    const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      throw new ValidationError('请输入有效的 JSON 地址');
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new ValidationError('仅支持 http:// 或 https:// 地址');
    }
    if (
      parsedUrl.hostname === '169.254.169.254' ||
      parsedUrl.hostname === 'metadata.google.internal'
    ) {
      throw new ValidationError('不允许访问该地址');
    }

    let response: Response;
    try {
      response = await fetch(parsedUrl.toString(), {
        signal: AbortSignal.timeout(15_000),
        headers: { Accept: 'application/json' },
      });
    } catch {
      throw new ValidationError('抓取失败：目标地址无法访问或超时');
    }
    if (!response.ok) throw new ValidationError(`抓取失败：HTTP ${response.status}`);

    const contentLength = Number(response.headers.get('content-length') || 0);
    const maxBytes = 5 * 1024 * 1024;
    if (contentLength > maxBytes)
      throw new ValidationError('文件过大（超过 5MB），请下载后改用本地导入');
    const text = await response.text();
    if (text.length > maxBytes) throw new ValidationError('文件过大（超过 5MB）');

    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new ValidationError('目标返回的内容不是有效的 JSON');
    }
    const list = (data as { stationRes?: unknown })?.stationRes;
    if (!Array.isArray(list)) throw new ValidationError('JSON 中缺少 stationRes 数组');
    if (list.length > 1000) throw new ValidationError('单次最多导入 1000 条车站');

    const items = list.map((item, index) => {
      const normalized = validateStationInput(item);
      return {
        ...normalized,
        id: undefined,
        title: normalized.title || `站点 ${index + 1}`,
      };
    });
    return c.json({ items });
  });

  // ---------- 备份与恢复 ----------

  app.get('/api/admin/export', async (c) => {
    const [lines, directions, stations, sites] = await Promise.all([
      c.env.DB.prepare('SELECT * FROM lines ORDER BY sort_order ASC').all<LineRow>(),
      c.env.DB.prepare('SELECT * FROM directions ORDER BY sort_order ASC').all<DirectionRow>(),
      c.env.DB.prepare('SELECT * FROM station_items ORDER BY sort_order ASC').all<StationRow>(),
      c.env.DB.prepare('SELECT * FROM sites ORDER BY name_zh ASC').all<SiteRow>(),
    ]);
    c.header('Content-Disposition', 'attachment; filename="gzmtr-broadcast-backup.json"');
    return c.json({
      formatVersion: 2,
      exportedAt: new Date().toISOString(),
      lines: (lines.results || []).map(mapLine),
      directions: (directions.results || []).map(mapDirection),
      sites: (sites.results || []).map(mapSite),
      stations: (stations.results || []).map((row) => ({
        id: row.id,
        directionId: row.direction_id,
        title: row.title,
        subtitle: row.subtitle,
        destination: row.destination,
        audioUrl: row.audio_url,
        arrivedAudioUrl: row.arrived_audio_url,
        sortOrder: row.sort_order,
        siteId: row.site_id,
      })),
    });
  });

  app.post('/api/admin/import', async (c) => {
    const body = await readJson(c);
    const record = body as {
      formatVersion?: unknown;
      lines?: unknown;
      directions?: unknown;
      sites?: unknown;
      stations?: unknown;
    };
    if (
      !Array.isArray(record?.lines) ||
      !Array.isArray(record?.directions) ||
      !Array.isArray(record?.stations) ||
      (record.sites !== undefined && !Array.isArray(record.sites))
    ) {
      throw new ValidationError('备份文件格式不正确');
    }
    const siteList = Array.isArray(record.sites) ? record.sites : null;
    if (
      record.lines.length > 500 ||
      record.directions.length > 2000 ||
      record.stations.length > 20000 ||
      (siteList && siteList.length > 10000)
    ) {
      throw new ValidationError('备份数据超出单次恢复上限');
    }

    const lineIds = new Set<string>();
    const validLines = record.lines.map((item) => {
      const id = (item as { id?: unknown })?.id;
      if (typeof id !== 'string' || !isValidId(id) || lineIds.has(id)) {
        throw new ValidationError('备份中存在无效或重复的线路 ID');
      }
      lineIds.add(id);
      return { id, input: validateLineInput(item) };
    });

    const directionIds = new Set<string>();
    const validDirections = record.directions.map((item) => {
      const id = (item as { id?: unknown })?.id;
      if (typeof id !== 'string' || !isValidId(id) || directionIds.has(id)) {
        throw new ValidationError('备份中存在无效或重复的方向 ID');
      }
      const input = validateDirectionInput(item);
      if (!lineIds.has(input.lineId)) throw new ValidationError('备份中的方向关联了不存在的线路');
      directionIds.add(id);
      return { id, input };
    });

    const siteIds = new Set<string>();
    const siteKeys = new Set<string>();
    const validSites = (siteList || []).map((item) => {
      const id = (item as { id?: unknown })?.id;
      if (typeof id !== 'string' || !isValidId(id) || siteIds.has(id)) {
        throw new ValidationError('备份中存在无效或重复的站点 ID');
      }
      const input = validateSiteInput(item);
      if (siteKeys.has(input.nameKey)) throw new ValidationError('备份中存在重复的站点名称');
      siteIds.add(id);
      siteKeys.add(input.nameKey);
      return { id, input };
    });

    const stationIds = new Set<string>();
    const validStations = record.stations.map((item) => {
      const row = item as { id?: unknown; directionId?: unknown };
      if (typeof row?.id !== 'string' || !isValidId(row.id) || stationIds.has(row.id)) {
        throw new ValidationError('备份中存在无效或重复的车站 ID');
      }
      const input = validateStationInput(item);
      const directionId = typeof row.directionId === 'string' ? row.directionId : '';
      if (!directionIds.has(directionId))
        throw new ValidationError('备份中的车站关联了不存在的方向');
      const rawItem = item as Record<string, unknown>;
      const hasSiteField = 'siteId' in rawItem || 'site_id' in rawItem;
      const siteMode: string | null | undefined = hasSiteField ? (input.siteId ?? null) : undefined;
      if (typeof siteMode === 'string' && !siteIds.has(siteMode)) {
        throw new ValidationError('备份中的车站关联了未列出的站点');
      }
      stationIds.add(row.id);
      return { id: row.id, directionId, input, siteMode };
    });

    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM station_items'),
      c.env.DB.prepare('DELETE FROM sites'),
      c.env.DB.prepare('DELETE FROM directions'),
      c.env.DB.prepare('DELETE FROM lines'),
    ]);

    const now = new Date().toISOString();
    const siteStatements = validSites.map(({ id, input }) =>
      c.env.DB.prepare(
        `INSERT INTO sites (id, name_zh, name_en, name_key, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(id, input.nameZh, input.nameEn, input.nameKey, now, now),
    );
    await runInChunks(c.env.DB, siteStatements, 50);

    // 旧版备份或未携带 siteId 的条目在此处按站名补建/匹配站点
    const resolvedSiteIds = await resolveStationSiteIds(
      c.env.DB,
      validStations.map(({ input, siteMode }) => ({ title: input.title, siteId: siteMode })),
    );

    const lineStatements = validLines.map(({ id, input }) =>
      c.env.DB.prepare(
        `INSERT INTO lines (id, category, num, emblem, unit, tile_en, name_zh, name_en, color, text_color, path, status, sort_order, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        id,
        input.category,
        input.num,
        input.emblem,
        input.unit,
        input.tileEn,
        input.nameZh,
        input.nameEn,
        input.color,
        input.textColor,
        input.path,
        input.status,
        input.sortOrder,
        input.enabled,
        now,
        now,
      ),
    );
    const directionStatements = validDirections.map(({ id, input }) =>
      c.env.DB.prepare(
        `INSERT INTO directions (id, line_id, title_cn, title_en, section, style_type, custom_path, sort_order, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        id,
        input.lineId,
        input.titleCn,
        input.titleEn,
        input.section,
        input.styleType,
        input.customPath,
        input.sortOrder,
        input.enabled,
        now,
        now,
      ),
    );
    const stationStatements = validStations.map(({ id, directionId, input }, index) =>
      c.env.DB.prepare(
        `INSERT INTO station_items (id, direction_id, title, subtitle, destination, audio_url, arrived_audio_url, sort_order, site_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        id,
        directionId,
        input.title,
        input.subtitle,
        JSON.stringify(input.destination),
        input.audioUrl,
        input.arrivedAudioUrl,
        input.sortOrder ?? index,
        resolvedSiteIds[index] ?? null,
        now,
        now,
      ),
    );

    await runInChunks(c.env.DB, lineStatements, 50);
    await runInChunks(c.env.DB, directionStatements, 50);
    await runInChunks(c.env.DB, stationStatements, 50);
    await bumpCatalogVersion(c.env.DB);
    const siteCountRow = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM sites').first<{
      count: number;
    }>();

    return c.json({
      ok: true,
      counts: {
        lines: validLines.length,
        directions: validDirections.length,
        stations: validStations.length,
        sites: siteCountRow?.count || 0,
      },
    });
  });

  app.notFound((c) => c.json({ error: '接口不存在' }, 404));

  app.onError((err, c) => {
    if (err instanceof ValidationError) {
      return c.json({ error: err.message }, 400);
    }
    console.error('API error:', err);
    return c.json({ error: '服务器处理失败，请稍后重试' }, 500);
  });

  return app;
};

export type ApiApp = ReturnType<typeof createApiApp>;
