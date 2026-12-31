import { createApiApp, getPublicDirectionStations } from './api';
import { getHomeNotice, getPublicCatalog } from './db';
import { buildLlmsTxt, buildRobotsTxt, buildSitemapXml, getSeoData } from './seo';
import type { Env } from './types';
import {
  composePrerenderedHtml,
  isStationRoutePath,
  renderRoute,
  resolveStationPrefetch,
} from '../../src/server/entry-server.js';
import { buildInitialCatalogData } from '../../src/composables/useCatalog.js';

const apiApp = createApiApp();

const STATIC_ASSET_EXT_RE =
  /\.(?:png|jpe?g|gif|svg|webp|ico|css|m?js|map|woff2?|ttf|otf|mp3|wav|ogg|mp4|webm|webmanifest|json|xml)$/i;

interface PrerenderedEntry {
  appHtml: string;
  meta: Record<string, string>;
  initialPayload: Record<string, unknown>;
}

interface AssetsPageCache {
  prerenderPromise?: Promise<Record<string, PrerenderedEntry>>;
  ssgHtmlCache: Map<string, string>;
}

// 按 ASSETS 绑定对象缓存（同一部署的静态 HTML 与预渲染片段在 isolate 内不可变；测试间互不污染）
const pageCacheByAssets = new WeakMap<object, AssetsPageCache>();
const getPageCache = (assets: Fetcher): AssetsPageCache => {
  let cache = pageCacheByAssets.get(assets as object);
  if (!cache) {
    cache = { ssgHtmlCache: new Map() };
    pageCacheByAssets.set(assets as object, cache);
  }
  return cache;
};

const fetchPrerenderMap = async (request: Request, env: Env, cache: AssetsPageCache) => {
  if (!cache.prerenderPromise) {
    cache.prerenderPromise = env.ASSETS.fetch(
      new Request(new URL('/_prerendered.json', request.url).toString(), { method: 'GET' }),
    )
      .then(async (res) => {
        if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return {};
        const data = (await res.json()) as { pages?: Record<string, PrerenderedEntry> };
        return data?.pages && typeof data.pages === 'object' ? data.pages : {};
      })
      .catch(() => ({}));
  }
  return cache.prerenderPromise;
};

const resolveSiteUrl = (requestUrl: string, env: Env) => {
  const configured = (env.SITE_URL || '').trim().replace(/\/+$/, '');
  return configured || new URL(requestUrl).origin;
};

const handleSeoFile = async (pathname: string, request: Request, env: Env) => {
  const siteUrl = resolveSiteUrl(request.url, env);
  if (pathname === '/robots.txt') {
    return new Response(buildRobotsTxt(siteUrl), {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
      },
    });
  }

  let seoData = {
    paths: ['/', '/stations/metro', '/stations/intercity', '/stations/suburban'],
    llmsItems: [
      { title: '首页', path: '/' },
      { title: '地铁站点列表', path: '/stations/metro' },
      { title: '城际站点列表', path: '/stations/intercity' },
      { title: '市域站点列表', path: '/stations/suburban' },
    ],
  };
  try {
    seoData = await getSeoData(env.DB);
  } catch (error) {
    console.error('Failed to load SEO data from D1:', error);
  }

  if (pathname === '/sitemap.xml') {
    return new Response(buildSitemapXml(siteUrl, seoData.paths), {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
      },
    });
  }
  return new Response(buildLlmsTxt(siteUrl, seoData.llmsItems), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  });
};

const decorateAssetResponse = (pathname: string, response: Response) => {
  const headers = new Headers(response.headers);
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  if (pathname.startsWith('/assets/')) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else if ((headers.get('content-type') || '').includes('text/html')) {
    headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

const handleAdminShell = async (request: Request, pathname: string, env: Env) => {
  const response = await env.ASSETS.fetch(request);
  const text = await response.text();
  let html = text;
  if (html.includes('name="robots"')) {
    html = html.replace(
      /<meta\b[^>]*name="robots"[^>]*>/i,
      '<meta name="robots" content="noindex, nofollow" />',
    );
  } else if (html.includes('</head>')) {
    html = html.replace(
      /<\/head>/i,
      '<meta name="robots" content="noindex, nofollow" />\n  </head>',
    );
  }
  return decorateAssetResponse(
    pathname,
    new Response(html, { status: response.status, headers: response.headers }),
  );
};

const findCustomPathLocation = (catalog: Record<string, unknown>, pathname: string) => {
  const groups = (catalog?.directions || {}) as Record<
    string,
    Array<{ customPath?: string; styleType?: string; id: string }>
  >;
  for (const list of Object.values(groups)) {
    const matched = (list || []).find(
      (item) => item.customPath && item.customPath.replace(/\/+$/, '') === pathname,
    );
    if (matched) {
      const base = matched.styleType === 'intercity' ? '/stations/intercity' : '/stations/metro';
      return `${base}?direction=${encodeURIComponent(matched.id)}`;
    }
  }
  return null;
};

const htmlResponse = (html: string, headers: Record<string, string>) =>
  new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      ...headers,
    },
  });

const handlePageRequest = async (request: Request, pathname: string, env: Env) => {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return handleAdminShell(request, pathname, env);
  }

  // 先让 Assets 尝试命中真实静态文件或 SPA 壳（保留原有静态资源与测试行为）
  const assetResponse = await env.ASSETS.fetch(request);
  const assetContentType = assetResponse.headers.get('content-type') || '';
  if (!assetResponse.ok || !assetContentType.includes('text/html')) {
    return decorateAssetResponse(pathname, assetResponse);
  }

  const assetHtml = await assetResponse.text();
  // 非标准 SPA 壳（如单元测试 mock 的 HTML）直接透传，保证自定义 HTML 行为不变
  if (!assetHtml.includes('<div id="app"></div>')) {
    return decorateAssetResponse(
      pathname,
      new Response(assetHtml, {
        status: assetResponse.status,
        headers: assetResponse.headers,
      }),
    );
  }

  const url = new URL(request.url);
  const cache = getPageCache(env.ASSETS);

  // 1. 预渲染 SSG：命中构建期生成的页面片段且无查询参数，直接组装 HTML（无 D1 查询、无 Vue 运行时渲染）
  if (!url.search) {
    const cachedHtml = cache.ssgHtmlCache.get(pathname);
    if (cachedHtml) {
      return htmlResponse(cachedHtml, {
        'Cache-Control': 'public, max-age=0, must-revalidate',
        'X-Render-Mode': 'ssg',
      });
    }
    const prerenderMap = await fetchPrerenderMap(request, env, cache);
    const prerendered = prerenderMap[pathname];
    if (prerendered) {
      // 使用请求级 SITE_URL 修正 canonical / og:url 的源站，避免多域名预览串 canonical
      const siteUrl = resolveSiteUrl(request.url, env);
      const entry = siteUrl
        ? {
            ...prerendered,
            meta: {
              ...prerendered.meta,
              canonical: `${siteUrl}${pathname === '/' ? '/' : pathname}`,
            },
          }
        : prerendered;
      const html = composePrerenderedHtml(assetHtml, entry);
      if (cache.ssgHtmlCache.size > 64) cache.ssgHtmlCache.clear();
      cache.ssgHtmlCache.set(pathname, html);
      return htmlResponse(html, {
        'Cache-Control': 'public, max-age=0, must-revalidate',
        'X-Render-Mode': 'ssg',
      });
    }
  }

  // 2. 动态 SSR 补渲：新建线路、旧路径重定向、customPath、带查询参数的车站页等
  let catalog;
  try {
    const [baseCatalog, notice] = await Promise.all([
      getPublicCatalog(env.DB),
      getHomeNotice(env.DB),
    ]);
    catalog = { ...baseCatalog, notice };
  } catch (error) {
    console.error('SSR 查询目录失败，使用内置兜底目录：', error);
    catalog = buildInitialCatalogData();
  }

  const customPathTarget = findCustomPathLocation(catalog, pathname);
  if (customPathTarget) {
    return Response.redirect(new URL(customPathTarget, url.origin).toString(), 302);
  }

  let stationsData = null;
  if (isStationRoutePath(pathname)) {
    const prefetch = resolveStationPrefetch(pathname, url.searchParams);
    if (prefetch.directionId) {
      try {
        const payload = await getPublicDirectionStations(
          env,
          prefetch.directionId,
          prefetch.keywords,
        );
        stationsData = {
          directionId: prefetch.directionId,
          items: payload?.stationRes || [],
          direction: payload?.direction || null,
          line: payload?.line || null,
        };
      } catch (error) {
        console.error('SSR 预取车站列表失败：', error);
      }
    }
  }

  try {
    const result = await renderRoute({
      url: request.url,
      template: assetHtml,
      catalog,
      siteUrl: resolveSiteUrl(request.url, env),
      stationsData,
    });

    if (result.redirectedTo) {
      return Response.redirect(new URL(result.redirectedTo, url.origin).toString(), 302);
    }

    return htmlResponse(result.html, {
      // 车站 SSR 内嵌了带时效的音频票据，禁止浏览器/CDN 缓存页面
      'Cache-Control': stationsData ? 'private, no-store' : 'public, max-age=0, must-revalidate',
      'X-Render-Mode': 'ssr',
    });
  } catch (error) {
    console.error('Worker SSR 渲染失败，回退纯客户端渲染壳：', error);
    return htmlResponse(assetHtml, {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'X-Render-Mode': 'csr-fallback',
    });
  }
};

export const handleRequest = async (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> => {
  const { pathname } = new URL(request.url);

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return apiApp.fetch(request, env, ctx);
  }

  if (pathname === '/robots.txt' || pathname === '/sitemap.xml' || pathname === '/llms.txt') {
    return handleSeoFile(pathname, request, env);
  }

  if (pathname === '/_prerendered.json') {
    return new Response('Not Found', { status: 404 });
  }

  if (env.ASSETS) {
    if (
      (request.method !== 'GET' && request.method !== 'HEAD') ||
      pathname.startsWith('/assets/') ||
      pathname.startsWith('/static/') ||
      STATIC_ASSET_EXT_RE.test(pathname)
    ) {
      const response = await env.ASSETS.fetch(request);
      return decorateAssetResponse(pathname, response);
    }
    // Assets 对 HEAD 请求返回空 body，统一按 GET 拉取页面壳交由服务端渲染/组装
    const pageRequest =
      request.method === 'HEAD'
        ? new Request(request.url, { method: 'GET', headers: request.headers })
        : request;
    return handlePageRequest(pageRequest, pathname, env);
  }

  return new Response('Frontend assets are not configured. Run `pnpm build` first.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

export default {
  fetch: handleRequest,
};
