-- 全局站点表：跨线路/方向识别同一物理车站，用于后续线路图换乘展示
CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  name_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

ALTER TABLE station_items ADD COLUMN site_id TEXT REFERENCES sites(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_station_items_site ON station_items (site_id);

INSERT OR IGNORE INTO sites (id, name_zh, name_en, name_key, created_at, updated_at)
SELECT
  lower(hex(randomblob(12))),
  MIN(TRIM(title)),
  '',
  LOWER(REPLACE(REPLACE(TRIM(title), ' ', ''), char(12288), '')),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM station_items
WHERE TRIM(title) <> ''
GROUP BY LOWER(REPLACE(REPLACE(TRIM(title), ' ', ''), char(12288), ''));

UPDATE station_items
SET site_id = (
  SELECT s.id FROM sites s
  WHERE s.name_key = LOWER(REPLACE(REPLACE(TRIM(station_items.title), ' ', ''), char(12288), ''))
)
WHERE site_id IS NULL AND TRIM(title) <> '';
