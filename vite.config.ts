import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vite-plus';
import vue from '@vitejs/plugin-vue';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function seoFilesPlugin(siteUrl: string): Plugin {
  return {
    name: 'metro-seo-assets',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!siteUrl) return html;
        return [
          {
            tag: 'meta',
            attrs: { property: 'og:url', content: siteUrl },
            injectTo: 'head',
          },
          {
            tag: 'meta',
            attrs: {
              property: 'og:image',
              content: `${siteUrl}/static/images/Guangzhou_Metro_logo.svg`,
            },
            injectTo: 'head',
          },
          {
            tag: 'meta',
            attrs: {
              name: 'twitter:image',
              content: `${siteUrl}/static/images/Guangzhou_Metro_logo.svg`,
            },
            injectTo: 'head',
          },
        ];
      },
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: [
          '/index.html',
          '  Cache-Control: public, max-age=0, must-revalidate',
          '/admin',
          '  X-Robots-Tag: noindex, nofollow',
          '  Cache-Control: public, max-age=0, must-revalidate',
          '/assets/*',
          '  Cache-Control: public, max-age=31536000, immutable',
          '',
        ].join('\n'),
      });
    },
  };
}

const workerDevTarget = process.env.WORKER_DEV_URL || 'http://localhost:8787';
const devProxy = {
  '/api': { target: workerDevTarget, changeOrigin: false },
  '/robots.txt': { target: workerDevTarget, changeOrigin: false },
  '/sitemap.xml': { target: workerDevTarget, changeOrigin: false },
  '/llms.txt': { target: workerDevTarget, changeOrigin: false },
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = (env.VITE_SITE_URL || 'https://broadcaster.waterspo.top').replace(/\/+$/, '');

  return {
    plugins: [vue(), seoFilesPlugin(siteUrl)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    server: {
      proxy: devProxy,
    },
    preview: {
      proxy: devProxy,
    },
    fmt: {
      singleQuote: true,
      semi: true,
      printWidth: 100,
      ignorePatterns: [
        'dist/**',
        'dist-worker/**',
        '.ssr-node-build/**',
        'public/**',
        'pnpm-lock.yaml',
        'README.md',
        '.wrangler/**',
      ],
    },
    lint: {
      ignorePatterns: [
        'dist/**',
        'dist-worker/**',
        '.ssr-node-build/**',
        'public/**',
        'node_modules/**',
        '.wrangler/**',
      ],
      rules: {
        'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
        'vite-plus/prefer-vite-plus-imports': 'error',
      },
      overrides: [
        {
          files: ['vite.config.ts'],
          rules: {
            'vite-plus/prefer-vite-plus-imports': 'off',
          },
        },
      ],
    },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.mjs'],
    },
  };
});
