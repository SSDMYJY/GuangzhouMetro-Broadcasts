import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ALL_LINES } from '../src/data/home-lines.js';
import { INITIAL_DIRECTIONS } from '../src/data/initial-directions.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isRemote = process.argv.includes('--remote');

const sqlValue = (value) => {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return String(Math.trunc(value));
  return `'${String(value).replace(/'/g, "''")}'`;
};

const now = new Date().toISOString();
const statements = [];

ALL_LINES.forEach((line, index) => {
  const status = line.status || 'upcoming';
  const pathValue = line.to || '';
  statements.push(
    [
      'INSERT OR IGNORE INTO lines',
      '(id, category, num, emblem, unit, tile_en, name_zh, name_en, color, text_color, path, status, sort_order, enabled, created_at, updated_at)',
      'VALUES (',
      [
        sqlValue(line.id),
        sqlValue(line.category || 'metro'),
        sqlValue(line.num || ''),
        sqlValue(line.emblem || ''),
        sqlValue(line.unit || '号线'),
        sqlValue(line.tileEn || ''),
        sqlValue(line.nameZh),
        sqlValue(line.nameEn || ''),
        sqlValue(line.color || '#00629B'),
        sqlValue(line.textColor || '#FFFFFF'),
        sqlValue(pathValue),
        sqlValue(status),
        sqlValue(index),
        '1',
        sqlValue(now),
        sqlValue(now),
      ].join(', '),
      ');',
    ].join(' '),
  );
});

INITIAL_DIRECTIONS.forEach((dir) => {
  statements.push(
    [
      'INSERT OR IGNORE INTO directions',
      '(id, line_id, title_cn, title_en, section, style_type, custom_path, sort_order, enabled, created_at, updated_at)',
      'VALUES (',
      [
        sqlValue(dir.id),
        sqlValue(dir.lineId),
        sqlValue(dir.titleCn),
        sqlValue(dir.titleEn || ''),
        sqlValue(dir.section || ''),
        sqlValue(dir.styleType || 'metro'),
        sqlValue(dir.customPath || ''),
        sqlValue(dir.sortOrder || 0),
        dir.enabled === false ? '0' : '1',
        sqlValue(now),
        sqlValue(now),
      ].join(', '),
      ');',
    ].join(' '),
  );
});

statements.push('');

const outDir = path.join(rootDir, '.wrangler');
fs.mkdirSync(outDir, { recursive: true });
const seedFile = path.join(outDir, isRemote ? 'seed-remote.sql' : 'seed-local.sql');
fs.writeFileSync(seedFile, statements.join('\n'), 'utf8');

console.log(`已生成种子 SQL：${seedFile}`);
console.log(
  `准备导入 ${ALL_LINES.length} 条线路、${INITIAL_DIRECTIONS.length} 个初始方向到 ${isRemote ? '远端' : '本地'} D1（使用 INSERT OR IGNORE，不会覆盖已有数据）。`,
);

const wranglerBin = path.join(rootDir, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const args = [
  wranglerBin,
  'd1',
  'execute',
  'gzmtr-broadcast-db',
  isRemote ? '--remote' : '--local',
  '--file',
  path.relative(rootDir, seedFile),
  '--yes',
];

const result = spawnSync(process.execPath, args, {
  cwd: rootDir,
  stdio: 'inherit',
});

if (result.status !== 0) {
  console.error('种子导入失败，请确认已完成 D1 迁移且 wrangler 已正确配置。');
  process.exit(result.status || 1);
}
