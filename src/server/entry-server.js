import { createSSRApp } from 'vue';
import { renderToString } from '@vue/server-renderer';
import App from '@/App.vue';
import { createAppRouter } from '@/router';
import { SITE_NAME, SITE_DESCRIPTION } from '@/router/route-manifest';
import { CATALOG_INJECTION_KEY, createCatalogStore } from '@/composables/useCatalog';
export { buildInitialCatalogData } from '@/composables/useCatalog';
import { STATIONS_INJECTION_KEY } from '@/composables/useStationResource';
import { INITIAL_DIRECTIONS } from '@/data/initial-directions';
import { resolveStationParams } from '@/utils/station-params';

export const DEFAULT_STATION_PARAMS = Object.freeze({
  line: '3b4',
  key1: 'AirportNToPanyuSquare',
  key2: 'AirportNStart',
  towards: 'apn2pys',
});

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const serializeForScript = (payload) => JSON.stringify(payload).replace(/</g, '\\u003c');

const replaceOrInjectMeta = (html, attr, attrValue, tagHtml) => {
  const pattern = new RegExp(`<meta\\b[^>]*\\b${attr}="${attrValue}"[^>]*>`, 'i');
  if (pattern.test(html)) return html.replace(pattern, tagHtml);
  return html.replace(/<\/head>/i, `  ${tagHtml}\n  </head>`);
};

const buildMeta = ({ route, url, siteUrl, catalogStore }) => {
  const isAdmin = route.path === '/admin' || Boolean(route.meta.noindex);
  let title = route.meta.fullTitle || `${route.meta.title} - ${SITE_NAME}`;
  if (route.meta.dynamicLine) {
    const line = catalogStore.findLineByRoutePath(route.path);
    if (line) title = `${line.nameZh} - ${SITE_NAME}`;
  }
  const description = route.meta.description || SITE_DESCRIPTION;
  const origin = (siteUrl || url.origin || '').replace(/\/+$/, '');
  const canonicalPath = route.path === '/' ? '/' : route.path;
  const canonical = `${origin || url.origin}${canonicalPath}`;
  const robots = isAdmin ? 'noindex, nofollow' : 'index, follow, max-image-preview:large';
  return { title, description, canonical, robots, isAdmin };
};

export const injectHeadMeta = (template, meta) => {
  let html = template;
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(meta.title)}</title>`);
  } else {
    html = html.replace(/<head>/i, `<head>\n    <title>${escapeHtml(meta.title)}</title>`);
  }

  html = replaceOrInjectMeta(
    html,
    'name',
    'description',
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
  );
  html = replaceOrInjectMeta(
    html,
    'name',
    'robots',
    `<meta name="robots" content="${escapeHtml(meta.robots)}" />`,
  );
  html = replaceOrInjectMeta(
    html,
    'property',
    'og:title',
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
  );
  html = replaceOrInjectMeta(
    html,
    'property',
    'og:description',
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
  );
  html = replaceOrInjectMeta(
    html,
    'property',
    'og:url',
    `<meta property="og:url" content="${escapeHtml(meta.canonical)}" />`,
  );

  html = html.replace(/<link\b[^>]*\brel="canonical"[^>]*>\s*/gi, '');
  const canonicalTag = `<link rel="canonical" href="${escapeHtml(meta.canonical)}" />`;
  html = html.replace(/<\/head>/i, `  ${canonicalTag}\n  </head>`);
  return html;
};

export const injectAppHtml = (template, appHtml, initialPayload, meta) => {
  let html = injectHeadMeta(template, meta);
  const containerPattern = /<div\s+id="app"\s*>([\s\S]*?)<\/div>/i;
  if (containerPattern.test(html)) {
    const scriptTag = initialPayload
      ? `<script>window.__INITIAL_DATA__=${serializeForScript(initialPayload)};</script>`
      : '';
    html = html.replace(containerPattern, `<div id="app">${appHtml}</div>${scriptTag}`);
  }
  return html;
};

// 与车站列表组件的默认方向解析规则保持一致，用于服务端预取方向与过滤关键词。
export const resolveStationPrefetch = (pathname, searchParams) => {
  const query = Object.fromEntries(searchParams.entries());
  const isIntercity = pathname !== '/stations/metro';
  const defaults = isIntercity
    ? {
        line: '72',
        key1: 'ZhaoqingToXiaojinkou',
        key2: 'ZhaoqingStart',
        towards: '2xjk',
        isexpress: 'local',
      }
    : DEFAULT_STATION_PARAMS;
  const params = resolveStationParams(query, defaults);
  const keywords = [query.key1, query.key2].filter(
    (value) => typeof value === 'string' && value.trim(),
  );

  let directionId = params.direction || '';
  if (!directionId) {
    directionId = INITIAL_DIRECTIONS.find(
      (item) => item.id === `dir-${params.line}-${params.towards}`,
    )?.id;
  }
  if (!directionId && isIntercity) directionId = 'dir-72-local-xjk2zq';

  return {
    directionId: directionId || '',
    keywords: keywords.map((keyword) => keyword.trim()),
  };
};

export const isStationRoutePath = (pathname) =>
  pathname === '/stations/metro' ||
  pathname === '/stations/intercity' ||
  pathname === '/stations/suburban';

export async function renderBodyAndMeta({ url, catalog, siteUrl = '', stationsData = null }) {
  const parsedUrl = typeof url === 'string' ? new URL(url, 'https://local.invalid') : url;
  const catalogStore = createCatalogStore(catalog || null);
  const app = createSSRApp(App);
  const renderErrors = [];
  app.config.errorHandler = (err) => {
    renderErrors.push(err);
  };
  app.provide(CATALOG_INJECTION_KEY, catalogStore);
  if (stationsData) {
    app.provide(STATIONS_INJECTION_KEY, stationsData);
  }

  const router = createAppRouter({ catalogStore });
  app.use(router);
  await router.push(`${parsedUrl.pathname}${parsedUrl.search}`);
  await router.isReady();

  const currentRoute = router.currentRoute.value;
  if (currentRoute.redirectedFrom) {
    return {
      redirectedTo: currentRoute.fullPath,
      appHtml: '',
      meta: null,
      initialPayload: null,
      path: currentRoute.path,
    };
  }

  const appHtml = await renderToString(app);
  if (renderErrors.length) {
    throw renderErrors[0];
  }
  const meta = buildMeta({
    route: currentRoute,
    url: parsedUrl,
    siteUrl,
    catalogStore,
  });
  const initialPayload = {
    catalog: {
      version: catalog?.version || 0,
      lines: catalog?.lines || catalogStore.lines.value,
      directions: catalog?.directions || catalogStore.directionsByLine.value,
      notice: catalog?.notice || catalogStore.notice.value,
    },
    stations: stationsData
      ? {
          directionId: stationsData.directionId,
          items: stationsData.items || [],
          direction: stationsData.direction || null,
          line: stationsData.line || null,
        }
      : null,
  };

  return {
    appHtml,
    meta,
    initialPayload,
    redirectedTo: null,
    path: currentRoute.path,
  };
}

export async function renderRoute({ url, template, catalog, siteUrl = '', stationsData = null }) {
  const rendered = await renderBodyAndMeta({ url, catalog, siteUrl, stationsData });
  if (rendered.redirectedTo) {
    return { redirectedTo: rendered.redirectedTo, html: '', meta: null };
  }
  return {
    html: injectAppHtml(template, rendered.appHtml, rendered.initialPayload, rendered.meta),
    meta: rendered.meta,
    redirectedTo: null,
    path: rendered.path,
  };
}

// 组装预渲染片段为完整 HTML（Worker 缓存渲染结果后复用）
export const composePrerenderedHtml = (template, prerendered) =>
  injectAppHtml(template, prerendered.appHtml, prerendered.initialPayload, prerendered.meta);

export const getSsgRoutes = (catalogData) => {
  const lines = Array.isArray(catalogData?.lines) ? catalogData.lines : [];
  const paths = new Set(['/']);
  for (const line of lines) {
    const path = line.path || line.to;
    if (line.status === 'live' && path && typeof path === 'string') {
      paths.add(path);
    }
  }
  return Array.from(paths);
};
