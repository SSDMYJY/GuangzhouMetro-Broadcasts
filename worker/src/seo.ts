import type { DirectionRow, LineRow } from './types';

const SITE_NAME = '广州/佛山地铁报站模拟器';
const SITE_DESCRIPTION =
  '广州/佛山地铁报站模拟器，在线试听广州地铁与广肇城际的普通话、粤语与英语站名报站音频。';

const CORE_ROUTES = [
  { path: '/', title: '首页' },
  { path: '/stations/metro', title: '地铁站点列表' },
  { path: '/stations/intercity', title: '城际站点列表' },
  { path: '/stations/suburban', title: '市域站点列表' },
];

const xmlEscape = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export const buildRobotsTxt = (siteUrl: string) =>
  [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    '',
    '# AI / LLM 爬虫（GEO）',
    ...[
      'GPTBot',
      'OAI-SearchBot',
      'ChatGPT-User',
      'ClaudeBot',
      'anthropic-ai',
      'PerplexityBot',
      'Google-Extended',
      'Applebot-Extended',
    ]
      .map((bot) => `User-agent: ${bot}\nAllow: /\nDisallow: /admin\n`)
      .join(''),
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n');

export const buildSitemapXml = (siteUrl: string, paths: string[]) => {
  const lastmod = new Date().toISOString().slice(0, 10);
  const uniquePaths = Array.from(new Set(['/', ...paths])).filter(
    (path) => path && path !== '/admin' && !path.startsWith('/admin/'),
  );
  const urls = uniquePaths
    .map((path) =>
      [
        '  <url>',
        `    <loc>${xmlEscape(`${siteUrl}${path}`)}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${path === '/' ? 'weekly' : 'monthly'}</changefreq>`,
        `    <priority>${path === '/' ? '1.0' : '0.8'}</priority>`,
        '  </url>',
      ].join('\n'),
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
};

export const buildLlmsTxt = (siteUrl: string, items: Array<{ title: string; path: string }>) =>
  [
    `# ${SITE_NAME}`,
    '',
    '> 网站在线播放广州地铁与城际报站音频，支持普通话、粤语、英语三种语言，可按线路选择方向并逐站播放或停止播放。',
    '',
    '## 内容',
    ...items.map((item) => `- [${item.title}](${siteUrl}${item.path})`),
    '',
    '## 说明',
    `- ${SITE_DESCRIPTION}`,
    '- 报站音频由爱好者提供，仅供学习、研究与怀旧用途，并非广州地铁官方产品或服务。',
    '',
  ].join('\n');

export const getSeoData = async (db: D1Database) => {
  const [lineResult, directionResult] = await Promise.all([
    db
      .prepare("SELECT * FROM lines WHERE enabled = 1 AND status = 'live' ORDER BY sort_order ASC")
      .all<LineRow>(),
    db
      .prepare('SELECT * FROM directions WHERE enabled = 1 ORDER BY sort_order ASC')
      .all<DirectionRow>(),
  ]);
  const lines = lineResult.results || [];
  const liveLineIds = new Set(lines.map((line) => line.id));
  const paths: string[] = CORE_ROUTES.map((route) => route.path);
  const llmsItems: Array<{ title: string; path: string }> = [
    ...CORE_ROUTES,
    ...lines.filter((line) => line.path).map((line) => ({ title: line.name_zh, path: line.path })),
  ];

  for (const line of lines) {
    if (line.path) paths.push(line.path);
  }
  for (const direction of directionResult.results || []) {
    if (liveLineIds.has(direction.line_id) && direction.custom_path) {
      paths.push(direction.custom_path);
      llmsItems.push({ title: direction.title_cn, path: direction.custom_path });
    }
  }

  return { paths, llmsItems };
};
