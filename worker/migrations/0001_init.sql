-- 广州/佛山地铁报站模拟器：后台管理初始数据表
CREATE TABLE IF NOT EXISTS lines (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'metro' CHECK (category IN ('metro', 'intercity')),
  num TEXT NOT NULL DEFAULT '',
  emblem TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '号线',
  tile_en TEXT NOT NULL DEFAULT '',
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#00629B',
  text_color TEXT NOT NULL DEFAULT '#FFFFFF',
  path TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'upcoming')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lines_order ON lines (enabled, sort_order);

CREATE TABLE IF NOT EXISTS directions (
  id TEXT PRIMARY KEY,
  line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  title_cn TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  section TEXT NOT NULL DEFAULT '',
  style_type TEXT NOT NULL DEFAULT 'metro' CHECK (style_type IN ('metro', 'intercity')),
  custom_path TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_directions_line ON directions (line_id, enabled, sort_order);

CREATE TABLE IF NOT EXISTS station_items (
  id TEXT PRIMARY KEY,
  direction_id TEXT NOT NULL REFERENCES directions(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  destination TEXT NOT NULL DEFAULT '[]',
  audio_url TEXT NOT NULL DEFAULT '',
  arrived_audio_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_station_items_direction ON station_items (direction_id, sort_order);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions (expires_at);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO app_meta (key, value) VALUES ('catalog_version', '1');
