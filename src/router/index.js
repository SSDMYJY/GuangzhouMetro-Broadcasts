import { createMemoryHistory, createRouter, createWebHistory } from 'vue-router';
import {
  LEGACY_ROUTE_REDIRECTS,
  ROUTE_MANIFEST,
  SITE_NAME,
  SITE_DESCRIPTION,
} from './route-manifest';

const pageComponents = {
  home: () => import('@/pages/index/index.vue'),
  line1: () => import('@/pages/line1/line1.vue'),
  line2: () => import('@/pages/line2/line2.vue'),
  line3: () => import('@/pages/line3/line3.vue'),
  line3B4: () => import('@/pages/line3/B4/index.vue'),
  line3B4Apn2hb: () => import('@/pages/line3/B4/apn2hb.vue'),
  line4: () => import('@/pages/line4/line4.vue'),
  line5: () => import('@/pages/line5/line5.vue'),
  line6: () => import('@/pages/line6/line6.vue'),
  line10: () => import('@/pages/line10/line10.vue'),
  line12: () => import('@/pages/line12/line12.vue'),
  line22: () => import('@/pages/line22/line22.vue'),
  intercityHome: () =>
    import('@/pages/guangzhou-zhaoqing-intercity/guangzhou-zhaoqing-intercity.vue'),
  intercityXiaojinkouZhaoqing: () =>
    import('@/pages/guangzhou-zhaoqing-intercity/xiaojinkou-zhaoqing.vue'),
  intercityExpressXiaojinkouZhaoqing: () =>
    import('@/pages/guangzhou-zhaoqing-intercity/express/xiaojinkou-zhaoqing.vue'),
  stationList: () => import('@/pages/station-list.vue'),
  stationListIntercity: () => import('@/pages/station-list-intercity.vue'),
  stationListSuburban: () => import('@/pages/station-list-suburban.vue'),
};

const legacyRoutes = Object.entries(LEGACY_ROUTE_REDIRECTS).map(([from, to]) => ({
  path: from,
  redirect: (route) => ({ path: to, query: route.query, hash: route.hash }),
}));

export const routes = [
  ...ROUTE_MANIFEST.map((item) => ({
    path: item.path,
    name: item.name,
    component: pageComponents[item.componentKey],
    meta: item,
  })),
  ...legacyRoutes,
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
];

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

router.afterEach((to) => {
  if (typeof document === 'undefined') return;
  document.title = to.meta.fullTitle || `${to.meta.title} - ${SITE_NAME}`;
  const description = to.meta.description || SITE_DESCRIPTION;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) {
    metaDesc.setAttribute('content', description);
  }
});

export default router;
