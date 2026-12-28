export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
  AUDIO_SIGNING_SECRET?: string;
  SITE_URL?: string;
  ALLOWED_ORIGINS?: string;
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
  created_at: string;
  updated_at: string;
}

export interface LineDTO {
  id: string;
  category: 'metro' | 'intercity';
  num: string;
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
}
