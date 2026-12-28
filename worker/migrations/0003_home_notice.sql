-- 首页公告条配置（单行记录，id 固定为 default；无记录时前端按默认自动文案展示）
CREATE TABLE IF NOT EXISTS home_notice (
  id TEXT PRIMARY KEY CHECK (id = 'default'),
  content TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  updated_at TEXT NOT NULL
);