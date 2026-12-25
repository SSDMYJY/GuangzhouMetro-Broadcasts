import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite-plus';
import { loadEnv, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import {
  FALLBACK_SITE_URL,
  ROUTE_MANIFEST,
  SITE_DESCRIPTION,
  SITE_NAME,
} from './src/router/route-manifest.js';

const absoluteUrl = (siteUrl: string, path: string) => `${siteUrl}${path === '/' ? '/' : path}`;

const buildRobotsTxt = (siteUrl: string) =>
  [
    'User-agent: *',
    'Allow: /',
    '',
    '# AI / LLM 爬虫（GEO）',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: anthropic-ai',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    'User-agent: Applebot-Extended',
    'Allow: /',
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n');

const buildSitemapXml = (siteUrl: string) => {
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = ROUTE_MANIFEST.map((route) =>
    [
      '  <url>',
      `    <loc>${absoluteUrl(siteUrl, route.path)}</loc>`,
      `    <lastmod>${lastmod}</lastmod>`,
      `    <changefreq>${route.changefreq}</changefreq>`,
      `    <priority>${route.priority}</priority>`,
      '  </url>',
    ].join('\n'),
  ).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
    '',
  ].join('\n');
};

const buildLlmsTxt = (siteUrl: string) =>
  [
    `# ${SITE_NAME}`,
    '',
    '> 网站在线播放广州地铁与广肇城际的真实报站音频，支持普通话、粤语、英语三种语言，可按线路选择方向并逐站播放或停止播放。',
    '',
    '## 内容',
    ...ROUTE_MANIFEST.map((route) => `- [${route.title}](${absoluteUrl(siteUrl, route.path)})`),
    '',
    '## 说明',
    `- ${SITE_DESCRIPTION}`,
    '- 报站音频由爱好者提供，仅供学习、研究与怀旧用途，并非广州地铁官方产品或服务。',
    '',
  ].join('\n');

// Cloudflare Pages 的 _redirects 只对已知页面路由做 200 改写，避免影响静态资源。
const buildRedirects = () =>
  [
    ...ROUTE_MANIFEST.filter((route) => route.path !== '/').flatMap((route) => [
      `${route.path} /index.html 200`,
      `${route.path}/ /index.html 200`,
    ]),
    '',
  ].join('\n');

const buildHeaders = () =>
  [
    '/robots.txt',
    '  Content-Type: text/plain; charset=utf-8',
    '',
    '/sitemap.xml',
    '  Content-Type: application/xml; charset=utf-8',
    '',
    '/llms.txt',
    '  Content-Type: text/plain; charset=utf-8',
    '',
    '/index.html',
    '  Cache-Control: public, max-age=0, must-revalidate',
    '',
  ].join('\n');

export const seoFilesPlugin = (siteUrl: string): Plugin => {
  const files: Record<string, string> = {
    'robots.txt': buildRobotsTxt(siteUrl),
    'sitemap.xml': buildSitemapXml(siteUrl),
    'llms.txt': buildLlmsTxt(siteUrl),
    _redirects: buildRedirects(),
    _headers: buildHeaders(),
  };
  const contentTypes: Record<string, string> = {
    'robots.txt': 'text/plain; charset=utf-8',
    'sitemap.xml': 'application/xml; charset=utf-8',
    'llms.txt': 'text/plain; charset=utf-8',
    _redirects: 'text/plain; charset=utf-8',
    _headers: 'text/plain; charset=utf-8',
  };

  return {
    name: 'gzmtr-seo-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const fileName = (req.url || '').split('?')[0].replace(/^\//, '');
        if (!Object.prototype.hasOwnProperty.call(files, fileName)) {
          return next();
        }
        res.setHeader('Content-Type', contentTypes[fileName]);
        res.end(files[fileName]);
      });
    },
    generateBundle() {
      for (const fileName of Object.keys(files)) {
        this.emitFile({ type: 'asset', fileName, source: files[fileName] });
      }
    },
    transformIndexHtml(html) {
      const tags = [
        `<meta property="og:url" content="${siteUrl}/" />`,
        `<meta property="og:image" content="${siteUrl}/static/logo.png" />`,
        `<meta name="twitter:image" content="${siteUrl}/static/logo.png" />`,
      ].join('\n    ');
      return html.replace('</head>', `    ${tags}\n  </head>`);
    },
  };
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = (process.env.VITE_SITE_URL || env.VITE_SITE_URL || '').trim().replace(/\/+$/, '');
  const resolvedSiteUrl = siteUrl || FALLBACK_SITE_URL;

  if (!siteUrl) {
    console.warn(
      `[seo] 未配置 VITE_SITE_URL，sitemap.xml / robots.txt 将使用默认域名 ${FALLBACK_SITE_URL}`,
    );
  }

  return {
    plugins: [vue(), seoFilesPlugin(resolvedSiteUrl)],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
    },
    lint: {
      ignorePatterns: ['dist/**', 'public/**', 'pnpm-lock.yaml'],
      jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
      rules: {
        'vite-plus/prefer-vite-plus-imports': 'error',
        'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      },
      overrides: [
        {
          files: ['vite.config.ts'],
          rules: {
            // loadEnv 与 Plugin 类型仍由 vite（映射到 vite-plus-core）导出
            'vite-plus/prefer-vite-plus-imports': 'off',
          },
        },
      ],
    },
    fmt: {
      singleQuote: true,
      semi: true,
      printWidth: 100,
      ignorePatterns: ['dist/**', 'public/**', 'pnpm-lock.yaml', 'README.md'],
    },
    test: {
      include: ['tests/**/*.test.{js,mjs,ts}'],
    },
  };
});
