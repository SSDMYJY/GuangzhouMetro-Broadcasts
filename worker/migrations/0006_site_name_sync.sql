-- 站点英文名归并补齐：早期自动建站点只写入了中文名，这里从关联报站记录回填非空英文名
UPDATE sites
SET name_en = (
  SELECT TRIM(si.subtitle)
  FROM station_items si
  WHERE si.site_id = sites.id AND TRIM(si.subtitle) <> ''
  ORDER BY si.sort_order ASC, si.rowid ASC
  LIMIT 1
)
WHERE TRIM(sites.name_en) = ''
  AND EXISTS (
    SELECT 1 FROM station_items si
    WHERE si.site_id = sites.id AND TRIM(si.subtitle) <> ''
  );
