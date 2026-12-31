export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
  AUDIO_SIGNING_SECRET?: string;
  SITE_URL?: string;
  ALLOWED_ORIGINS?: string;
}

export interface HomeNoticeRow {
  id: string;
  content: string;
  enabled: number;
  updated_at: string;
}

export interface HomeNoticeDTO {
  content: string;
  enabled: boolean;
  updatedAt: string;
}

export interface LineRow {
  id: string;
  category: string;
  num: string;
  emblem: string;
  unit: string;
  tile_en: string;
  name_zh: string;
  name_en: string;
  color: string;
  text_color: string;
  path: string;
  status: string;
  sort_order: number;
  enabled: number;
  created_at: string;
  updated_at: string;
}

export interface DirectionRow {
  id: string;
  line_id: string;
  title_cn: string;
  title_en: string;
  section: string;
  style_type: string;
  custom_path: string;
  sort_order: number;
  enabled: number;
  created_at: string;
  updated_at: string;
}

export interface StationRow {
  id: string;
  direction_id: string;
  title: string;
  subtitle: string;
  destination: string;
  audio_url: string;
  arrived_audio_url: string;
  sort_order: number;
  station_no: number | null;
  site_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteRow {
  id: string;
  name_zh: string;
  name_en: string;
  name_key: string;
  created_at: string;
  updated_at: string;
}

export interface SiteLineSummary {
  id: string;
  nameZh: string;
  num: string;
  color: string;
  category: 'metro' | 'intercity';
  stationNo?: number | null;
}

export interface SiteDTO {
  id: string;
  nameZh: string;
  nameEn: string;
  itemCount?: number;
  lines?: SiteLineSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface LineDTO {
  id: string;
  category: 'metro' | 'intercity';
  num: string;
  codePrefix: string;
  emblem: string;
  unit: string;
  tileEn: string;
  nameZh: string;
  nameEn: string;
  color: string;
  textColor: string;
  path: string;
  to?: string;
  status: 'live' | 'upcoming';
  sortOrder: number;
  enabled: boolean;
}

export interface DirectionDTO {
  id: string;
  lineId: string;
  titleCn: string;
  titleEn: string;
  section: string;
  styleType: 'metro' | 'intercity';
  customPath: string;
  sortOrder: number;
  enabled: boolean;
}

export interface NormalizedStationInput {
  id?: string;
  title: string;
  subtitle: string;
  destination: string[];
  audioUrl: string;
  arrivedAudioUrl: string;
  sortOrder: number;
  stationNo?: number | null;
  siteId?: string | null;
}
