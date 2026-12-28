import { createApiApp } from './api';
import { buildLlmsTxt, buildRobotsTxt, buildSitemapXml, getSeoData } from './seo';
import type { Env } from './types';

const apiApp = createApiApp();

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

  if (env.ASSETS) {
    const response = await env.ASSETS.fetch(request);
    return decorateAssetResponse(pathname, response);
  }

  return new Response('Frontend assets are not configured. Run `pnpm build` first.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};

export default {
  fetch: handleRequest,
};
