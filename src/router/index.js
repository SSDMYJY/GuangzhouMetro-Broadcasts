import { createMemoryHistory, createRouter, createWebHistory } from 'vue-router';
import {
  LEGACY_ROUTE_REDIRECTS,
  ROUTE_MANIFEST,
  SITE_NAME,
  SITE_DESCRIPTION,
} from './route-manifest';
import { useCatalog } from '@/composables/useCatalog';

const pageComponents = {
  home: () => import('@/pages/index/index.vue'),
  lineDetail: () => import('@/pages/line-detail.vue'),
};

// 原站点的特殊嵌套路由在新数据模型下的等价去向（保留旧链接与 query 不丢）。
const LEGACY_NESTED_REDIRECTS = {
  '/metro/3/b4': '/metro/3',
  '/metro/3/b4/airport-north-haibang': '/metro/3',
  '/intercity/guangzhou-zhaoqing/xiaojinkou-zhaoqing': '/intercity/guangzhou-zhaoqing',
  '/intercity/guangzhou-zhaoqing/xiaojinkou-zhaoqing/express': '/intercity/guangzhou-zhaoqing',
};

const LEGACY_LINE_COMPONENTS = new Set([
  'line1',
  'line2',
  'line3',
  'line3B4',
  'line3B4Apn2hb',
  'line4',
  'line5',
  'line6',
  'line10',
  'line12',
  'line22',
  'intercityHome',
  'intercityXiaojinkouZhaoqing',
  'intercityExpressXiaojinkouZhaoqing',
]);

const isNestedRedirectPath = (path) =>
  Object.prototype.hasOwnProperty.call(LEGACY_NESTED_REDIRECTS, path);

const legacyRoutes = Object.entries(LEGACY_ROUTE_REDIRECTS).map(([from, to]) => ({
  path: from,
  redirect: (route) => ({ path: to, query: route.query, hash: route.hash }),
}));

const legacyNestedRoutes = Object.entries(LEGACY_NESTED_REDIRECTS).map(([from, target]) => ({
  path: from,
  redirect: (route) => {
    const [targetPath, targetSearch] = target.split('?');
    const targetQuery = Object.fromEntries(new URLSearchParams(targetSearch || ''));
    return {
      path: targetPath,
      query: { ...route.query, ...targetQuery },
      hash: route.hash,
    };
  },
}));

const manifestRoutes = ROUTE_MANIFEST.filter((item) => !isNestedRedirectPath(item.path)).map(
  (item) => ({
    path: item.path,
    name: item.name,
    component: LEGACY_LINE_COMPONENTS.has(item.componentKey)
      ? pageComponents.lineDetail
      : pageComponents[item.componentKey],
    meta: item,
  }),
);

export const routes = [
  ...manifestRoutes,
  // 数据驱动的新增线路与分支路径（未写进静态 manifest 也能直接访问）
  {
    path: '/metro/:pathMatch(.*)+',
    name: 'metro-line-dynamic',
    component: pageComponents.lineDetail,
    meta: { title: '地铁线路', section: 'metro', dynamicLine: true },
  },
  {
    path: '/intercity/:pathMatch(.*)+',
    name: 'intercity-line-dynamic',
    component: pageComponents.lineDetail,
    meta: { title: '城际线路', section: 'intercity', dynamicLine: true },
  },
  ...legacyRoutes,
  ...legacyNestedRoutes,
  {
    path: '/admin',
    name: 'admin',
    component: () => import('@/pages/admin/AdminRoot.vue'),
    meta: {
      title: '后台管理',
      showPageHeader: false,
      hidePublicHeader: true,
      noindex: true,
    },
  },
  // 已移除的独立站点列表页：直接重定向到干净首页（丢弃 direction 等旧查询参数）
  {
    path: '/stations/metro',
    redirect: () => ({ path: '/', query: {} }),
  },
  {
    path: '/stations/intercity',
    redirect: () => ({ path: '/', query: {} }),
  },
  {
    path: '/stations/suburban',
    redirect: () => ({ path: '/', query: {} }),
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
];

export const createAppRouter = ({ catalogStore } = {}) => {
  const router = createRouter({
    history: typeof window !== 'undefined' ? createWebHistory() : createMemoryHistory(),
    routes,
    scrollBehavior(to, from, savedPosition) {
      if (savedPosition) return savedPosition;
      if (to.hash) {
        return { el: to.hash, top: 80 };
      }
      return { top: 0 };
    },
  });

  const ensureRobotsMeta = (noindex) => {
    if (typeof document === 'undefined') return;
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      'content',
      noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
    );
  };

  router.afterEach((to) => {
    if (typeof document === 'undefined') return;
    let title = to.meta.fullTitle || `${to.meta.title} - ${SITE_NAME}`;
    if (to.meta.dynamicLine) {
      const { findLineByRoutePath } = catalogStore || useCatalog();
      const line = findLineByRoutePath(to.path);
      if (line) title = `${line.nameZh} - ${SITE_NAME}`;
    }
    document.title = title;
    const description = to.meta.description || SITE_DESCRIPTION;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', description);
    }
    ensureRobotsMeta(Boolean(to.meta.noindex));
  });

  return router;
};

const router = createAppRouter();

export default router;
