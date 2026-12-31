import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');
const workerOutDir = path.join(rootDir, 'dist-worker');
const nodeSsrDir = path.join(rootDir, '.ssr-node-build');

const alias = { '@': path.join(rootDir, 'src') };

const isPortInUse = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
    socket.setTimeout(400, () => {
      socket.destroy();
      resolve(false);
    });
  });

const run = async () => {
  const startedAt = Date.now();
  const mode = process.env.VITE_BUILD_MODE || 'production';
  const env = loadEnv(mode, rootDir, '');
  const siteUrl = (env.VITE_SITE_URL || 'https://broadcaster.waterspo.top').replace(/\/+$/, '');
  // 本地 wrangler dev (workerd) 运行时持有 dist 目录句柄，此时不清空 dist 只覆盖写入
  const workerDevRunning = await isPortInUse(8787);

  // 1. 构建浏览器端 SPA 产物（dist/，index.html 保持纯客户端壳用于 /admin 与兜底）
  await build({
    configFile: path.join(rootDir, 'vite.config.ts'),
    mode,
    logLevel: 'warn',
    build: {
      emptyOutDir: !workerDevRunning,
    },
  });
  console.log('[build-ssr] 客户端构建完成');

  // 2. 构建 Node 版 SSR 渲染入口，在构建期预渲染已知静态页面
  await build({
    configFile: false,
    logLevel: 'warn',
    plugins: [vue()],
    resolve: { alias },
    define: { 'process.env.NODE_ENV': '"production"' },
    ssr: { target: 'node', noExternal: true },
    build: {
      ssr: path.join(rootDir, 'src/server/entry-server.js'),
      outDir: nodeSsrDir,
      emptyOutDir: true,
      copyPublicDir: false,
      target: 'node22',
      minify: false,
      ssrEmitAssets: false,
      rollupOptions: {
        output: {
          format: 'es',
          entryFileNames: 'entry-server.mjs',
          codeSplitting: false,
        },
      },
    },
  });

  const nodeBuildFiles = fs.readdirSync(nodeSsrDir, { recursive: true });
  if (nodeBuildFiles.some((file) => String(file).endsWith('.js'))) {
    throw new Error(`SSR Node 构建不应拆出额外 JS chunk：${nodeBuildFiles.join(', ')}`);
  }

  const serverEntryPath = path.join(nodeSsrDir, 'entry-server.mjs');
  const serverMod = await import(`${pathToFileURL(serverEntryPath).href}?v=${Date.now()}`);
  const catalogData = serverMod.buildInitialCatalogData();
  const ssgPaths = serverMod.getSsgRoutes(catalogData);

  const pages = {};
  for (const routePath of ssgPaths) {
    const rendered = await serverMod.renderBodyAndMeta({
      url: new URL(routePath, siteUrl).toString(),
      catalog: catalogData,
      siteUrl,
    });
    if (rendered.redirectedTo || !rendered.appHtml) {
      throw new Error(`SSG 预渲染 ${routePath} 失败：意外重定向或空 HTML`);
    }
    pages[routePath] = {
      appHtml: rendered.appHtml,
      meta: rendered.meta,
      initialPayload: rendered.initialPayload,
    };
  }

  fs.writeFileSync(
    path.join(distDir, '_prerendered.json'),
    JSON.stringify({ siteUrl, pages }),
    'utf8',
  );
  fs.rmSync(nodeSsrDir, { recursive: true, force: true });
  console.log(`[build-ssr] SSG 预渲染完成（${ssgPaths.length} 个页面：${ssgPaths.join(', ')}）`);

  // 3. 构建 Cloudflare Worker 包（包含 .vue SFC 编译与 SSR renderer，供 wrangler 直接部署纯 JS）
  await build({
    configFile: false,
    logLevel: 'warn',
    plugins: [vue()],
    resolve: { alias },
    define: { 'process.env.NODE_ENV': '"production"', 'process.env.NODE_DEBUG': 'false' },
    ssr: { target: 'webworker', noExternal: true },
    build: {
      ssr: path.join(rootDir, 'worker/src/index.ts'),
      outDir: workerOutDir,
      emptyOutDir: !workerDevRunning,
      copyPublicDir: false,
      target: 'es2022',
      minify: false,
      ssrEmitAssets: false,
      rollupOptions: {
        output: {
          format: 'es',
          entryFileNames: 'index.js',
          codeSplitting: false,
        },
      },
    },
  });

  console.log(
    `[build-ssr] Worker 渲染包输出至 dist-worker/index.js（耗时 ${Date.now() - startedAt}ms）`,
  );
};

run().catch((error) => {
  console.error('[build-ssr] 构建失败：', error);
  process.exit(1);
});
