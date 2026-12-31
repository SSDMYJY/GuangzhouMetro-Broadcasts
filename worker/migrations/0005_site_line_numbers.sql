-- 站点在指定线路上的固定编号（同一线路跨方向共享，不同线路可各自编号）
CREATE TABLE IF NOT EXISTS site_line_numbers (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  station_no INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (site_id, line_id)
);

CREATE INDEX IF NOT EXISTS idx_site_line_numbers_line_no
  ON site_line_numbers (line_id, station_no);

-- 用每条线路首个方向（sort_order / created_at 最早）中各站点已有的顺序号初始化共享编号
INSERT OR IGNORE INTO site_line_numbers (site_id, line_id, station_no, updated_at)
SELECT site_id, line_id, station_no, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM (
  SELECT
    si.site_id AS site_id,
    d.line_id AS line_id,
    COALESCE(
      si.station_no,
      ROW_NUMBER() OVER (
        PARTITION BY d.line_id
        ORDER BY d.sort_order ASC, d.created_at ASC, d.id ASC, si.sort_order ASC
      )
    ) AS station_no,
    ROW_NUMBER() OVER (
      PARTITION BY d.line_id, si.site_id
      ORDER BY d.sort_order ASC, d.created_at ASC, d.id ASC, si.sort_order ASC
    ) AS pick_order
  FROM station_items si
  INNER JOIN directions d ON d.id = si.direction_id
  WHERE si.site_id IS NOT NULL
)
WHERE pick_order = 1;

-- 将共享编号同步回各方向的缓存列，保证同一站点在本线路所有方向编号一致
UPDATE station_items
SET station_no = (
  SELECT sln.station_no
  FROM site_line_numbers sln
  INNER JOIN directions d ON d.id = station_items.direction_id AND d.line_id = sln.line_id
  WHERE sln.site_id = station_items.site_id
)
WHERE site_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM site_line_numbers sln
    INNER JOIN directions d ON d.id = station_items.direction_id AND d.line_id = sln.line_id
    WHERE sln.site_id = station_items.site_id
  );
