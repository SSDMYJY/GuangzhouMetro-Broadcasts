import type { NormalizedStationInput } from './types';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const SAFE_PATH = /^\/(metro|intercity)\/[A-Za-z0-9_-]{1,60}(\/[A-Za-z0-9_-]{1,60})?$/;

const asRecord = (value: unknown, label: string): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError(`${label}格式不正确`);
  }
  return value as Record<string, unknown>;
};

const str = (value: unknown, maxLength: number, label: string, required = false) => {
  if (value === undefined || value === null) {
    if (required) throw new ValidationError(`请填写${label}`);
    return '';
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new ValidationError(`${label}必须是文本`);
  }
  const text = String(value).trim();
  if (required && !text) throw new ValidationError(`请填写${label}`);
  if (text.length > maxLength) throw new ValidationError(`${label}不能超过 ${maxLength} 个字符`);
  return text;
};

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], label: string): T => {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new ValidationError(`${label}取值无效`);
  }
  return value as T;
};

const boolInt = (value: unknown, fallback = 1) => {
  if (value === undefined || value === null) return fallback;
  return value === false || value === 0 ? 0 : 1;
};

const intValue = (value: unknown, fallback = 0) => {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) throw new ValidationError('排序值必须是数字');
  return Math.trunc(num);
};

const validPath = (value: unknown, label: string) => {
  const path = str(value, 140, label);
  if (!path) return '';
  if (path.includes('..') || path.includes('//') || !SAFE_PATH.test(path)) {
    throw new ValidationError(`${label}需形如 /metro/4 或 /intercity/xxx（仅限字母、数字、-、_）`);
  }
  return path;
};

const validAudioUrl = (value: unknown, label: string) => {
  const url = str(value, 2000, label);
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) {
    throw new ValidationError(`${label}必须以 http:// 或 https:// 开头`);
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('bad protocol');
    }
  } catch {
    throw new ValidationError(`${label}不是有效的 URL`);
  }
  return url;
};

export const validateNoticeInput = (body: unknown) => {
  const record = asRecord(body, '公告设置');
  const rawContent = record.content;
  if (
    rawContent !== undefined &&
    rawContent !== null &&
    typeof rawContent !== 'string' &&
    typeof rawContent !== 'number'
  ) {
    throw new ValidationError('公告内容必须是文本');
  }
  const content = String(rawContent ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (content.length > 200) throw new ValidationError('公告内容不能超过 200 个字符');
  return {
    content,
    enabled: boolInt(record.enabled, 1),
  };
};

export const parseDestinations = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .slice(0, 50);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parseDestinations(parsed);
      } catch {
        // 非 JSON 文本按逗号分隔处理
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 50);
  }
  return [];
};

export const validateLineInput = (body: unknown) => {
  const record = asRecord(body, '线路数据');
  const category = oneOf(record.category, ['metro', 'intercity'] as const, '线路类型');
  const status = oneOf(record.status, ['live', 'upcoming'] as const, '线路状态');
  const nameZh = str(record.nameZh ?? record.name_zh, 60, '中文名称', true);
  const nameEn = str(record.nameEn ?? record.name_en, 120, '英文名称');
  const num = str(record.num, 20, '编号');
  const emblem = str(record.emblem, 10, '徽标');
  const unit = str(record.unit, 12, '单位') || (category === 'intercity' ? '城际' : '号线');
  const tileEn = str(record.tileEn ?? record.tile_en, 60, '英文简称');
  const color = str(record.color, 7, '主题色') || '#00629B';
  const textColor = str(record.textColor ?? record.text_color, 7, '文字颜色') || '#FFFFFF';
  if (!HEX_COLOR.test(color) || !HEX_COLOR.test(textColor)) {
    throw new ValidationError('主题色和文字颜色需为 #RRGGBB 格式');
  }
  let path = validPath(record.path, '页面路径');
  if (!path && status === 'live') {
    const fallbackSlug = num || emblem || '';
    if (fallbackSlug && SAFE_ID.test(fallbackSlug)) {
      path = category === 'intercity' ? `/intercity/${fallbackSlug}` : `/metro/${fallbackSlug}`;
    }
  }

  return {
    category,
    status,
    nameZh,
    nameEn,
    num,
    emblem,
    unit,
    tileEn,
    color,
    textColor,
    path,
    sortOrder: intValue(record.sortOrder ?? record.sort_order, 0),
    enabled: boolInt(record.enabled, 1),
  };
};

export const validateDirectionInput = (body: unknown) => {
  const record = asRecord(body, '方向数据');
  return {
    lineId: str(record.lineId ?? record.line_id, 80, '所属线路', true),
    titleCn: str(record.titleCn ?? record.title_cn, 120, '中文标题', true),
    titleEn: str(record.titleEn ?? record.title_en, 200, '英文标题'),
    section: str(record.section, 40, '分组标题'),
    styleType: oneOf(
      record.styleType ?? record.style_type ?? 'metro',
      ['metro', 'intercity'] as const,
      '音频样式',
    ),
    customPath: validPath(record.customPath ?? record.custom_path, '自定义路径'),
    sortOrder: intValue(record.sortOrder ?? record.sort_order, 0),
    enabled: boolInt(record.enabled, 1),
  };
};

export const isValidId = (value: string) => SAFE_ID.test(value);

export const normalizeSiteNameKey = (value: string) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, '')
    .toLowerCase();

export const validateSiteInput = (body: unknown) => {
  const record = asRecord(body, '站点数据');
  const nameZh = str(record.nameZh ?? record.name_zh, 120, '中文站名', true);
  const nameKey = normalizeSiteNameKey(nameZh);
  if (!nameKey) throw new ValidationError('中文站名不能为空');
  const rawId = record.id;
  const id = typeof rawId === 'string' && SAFE_ID.test(rawId) ? rawId : undefined;
  return {
    id,
    nameZh,
    nameEn: str(record.nameEn ?? record.name_en, 200, '英文站名'),
    nameKey,
  };
};

const parseStationNo = (value: unknown): number | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  if (!/^\d+$/.test(text)) {
    throw new ValidationError('车站顺序编号需为 1–999 的整数（线路号由系统自动读取，无需填写）');
  }
  const num = Number(text);
  if (!Number.isInteger(num) || num < 1 || num > 999) {
    throw new ValidationError('车站顺序编号需为 1–999 的整数');
  }
  return num;
};

const parseStationSiteId = (value: unknown): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  if (typeof value === 'string' && SAFE_ID.test(value.trim())) return value.trim();
  throw new ValidationError('关联站点 ID 格式不正确');
};

export const validateStationInput = (body: unknown): NormalizedStationInput => {
  const record = asRecord(body, '车站数据');
  const src = record.src;
  const srcApproach =
    src && typeof src === 'object' && !Array.isArray(src)
      ? (src as Record<string, unknown>).approach
      : undefined;
  const srcArrived =
    src && typeof src === 'object' && !Array.isArray(src)
      ? (src as Record<string, unknown>).arrived
      : undefined;
  const audioUrl = validAudioUrl(
    record.audioUrl ?? record.audio_url ?? srcApproach ?? (typeof src === 'string' ? src : ''),
    '音频链接',
  );
  const arrivedAudioUrl = validAudioUrl(
    record.arrivedAudioUrl ?? record.arrived_audio_url ?? srcArrived,
    '到站音频链接',
  );
  const destination = parseDestinations(record.destination);
  for (const keyword of destination) {
    if (keyword.length > 120) throw new ValidationError('过滤关键词不能超过 120 个字符');
  }
  const rawId = record.id;
  const id = typeof rawId === 'string' && SAFE_ID.test(rawId) ? rawId : undefined;

  return {
    id,
    title: str(record.title, 120, '中文站名', true),
    subtitle: str(record.subtitle, 200, '英文站名'),
    destination,
    audioUrl,
    arrivedAudioUrl,
    sortOrder: intValue(record.sortOrder ?? record.sort_order, 0),
    stationNo: parseStationNo('stationNo' in record ? record.stationNo : record.station_no),
    siteId: parseStationSiteId('siteId' in record ? record.siteId : record.site_id),
  };
};

export const validateStationBatch = (body: unknown) => {
  if (!body || typeof body !== 'object' || !Array.isArray((body as { items?: unknown }).items)) {
    throw new ValidationError('批量保存参数需包含 items 数组');
  }
  const items = (body as { items: unknown[] }).items;
  if (items.length > 500) throw new ValidationError('单个方向最多保存 500 条车站记录');
  return items.map(validateStationInput);
};

export const validateSiteLineNumbersBody = (body: unknown) => {
  if (!body || typeof body !== 'object' || !Array.isArray((body as { items?: unknown }).items)) {
    throw new ValidationError('线路编号参数需包含 items 数组');
  }
  const rawItems = (body as { items: unknown[] }).items;
  if (rawItems.length > 2000) throw new ValidationError('单条线路最多设置 2000 个站点编号');

  const seenSites = new Set<string>();
  const seenNumbers = new Set<number>();
  return rawItems.map((raw) => {
    const record = asRecord(raw, '站点编号项');
    const siteId = typeof record.siteId === 'string' ? record.siteId.trim() : '';
    if (!siteId || !isValidId(siteId)) throw new ValidationError('站点 ID 格式不正确');
    if (seenSites.has(siteId)) throw new ValidationError('同一线路中站点 ID 重复');
    seenSites.add(siteId);

    const stationNo = parseStationNo('stationNo' in record ? record.stationNo : record.station_no);
    if (stationNo == null) throw new ValidationError('站点编号不能为空，需为 1–999 的整数');
    if (seenNumbers.has(stationNo)) {
      throw new ValidationError(`编号 ${stationNo} 重复：同一线路内不同站点的编号不能重复`);
    }
    seenNumbers.add(stationNo);
    return { siteId, stationNo };
  });
};
