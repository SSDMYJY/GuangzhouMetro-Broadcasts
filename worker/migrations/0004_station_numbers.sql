ALTER TABLE station_items ADD COLUMN station_no INTEGER;

UPDATE station_items
SET station_no = (
  SELECT numbered.seq_no
  FROM (
    SELECT id, ROW_NUMBER() OVER (
      PARTITION BY direction_id ORDER BY sort_order ASC, created_at ASC, id ASC
    ) AS seq_no
    FROM station_items
  ) AS numbered
  WHERE numbered.id = station_items.id
);

CREATE INDEX IF NOT EXISTS idx_station_items_direction_no ON station_items (direction_id, station_no);
