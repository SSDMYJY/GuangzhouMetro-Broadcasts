import { computed, ref } from 'vue';
import { ALL_LINES } from '@/data/home-lines';
import { INITIAL_DIRECTIONS } from '@/data/initial-directions';
import { fetchPublicCatalog } from '@/api/catalog-api';

const buildFallbackCatalog = () => {
  const lines = ALL_LINES.map((line, index) => ({
    id: line.id,
    category: line.category,
    num: line.num || '',
    emblem: line.emblem || '',
    unit: line.unit || '号线',
    tileEn: line.tileEn || '',
    nameZh: line.nameZh,
    nameEn: line.nameEn || '',
    color: line.color || '#00629B',
    textColor: line.textColor || '#FFFFFF',
    path: line.to || '',
    to: line.status === 'live' && line.to ? line.to : undefined,
    status: line.status || 'upcoming',
    sortOrder: index,
    enabled: true,
  }));

  const directions = {};
  for (const item of INITIAL_DIRECTIONS) {
    if (item.enabled === false) continue;
    if (!directions[item.lineId]) directions[item.lineId] = [];
    directions[item.lineId].push({
      id: item.id,
      lineId: item.lineId,
      titleCn: item.titleCn,
      titleEn: item.titleEn || '',
      section: item.section || '',
      styleType: item.styleType || 'metro',
      customPath: item.customPath || '',
      sortOrder: item.sortOrder ?? 0,
      enabled: true,
    });
  }
  return { version: 0, lines, directions };
};

const FALLBACK_CATALOG = buildFallbackCatalog();

const lines = ref(FALLBACK_CATALOG.lines);
const directionsByLine = ref(FALLBACK_CATALOG.directions);
const version = ref(0);
const loading = ref(false);
const synced = ref(false);
const lastSyncedAt = ref(0);
let inFlightPromise = null;

export function useCatalog() {
  const loadCatalog = async ({ force = false } = {}) => {
    if (inFlightPromise) return inFlightPromise;
    if (!force && synced.value && Date.now() - lastSyncedAt.value < 15_000) {
      return { lines: lines.value, directions: directionsByLine.value, version: version.value };
    }

    loading.value = true;
    inFlightPromise = fetchPublicCatalog()
      .then((data) => {
        if (Array.isArray(data?.lines)) {
          lines.value = data.lines;
          directionsByLine.value = data.directions || {};
          version.value = data.version || 1;
          synced.value = true;
          lastSyncedAt.value = Date.now();
        }
        return data;
      })
      .catch((error) => {
        if (!synced.value) {
          // 保留打包时的初始快照，保证后台 API 暂不可用时首页与线路页仍可浏览。
          console.warn('目录接口暂不可用，使用内置初始线路数据：', error?.message || error);
        }
        return null;
      })
      .finally(() => {
        loading.value = false;
        inFlightPromise = null;
      });

    return inFlightPromise;
  };

  const getLineDirections = (lineId) => directionsByLine.value[lineId] || [];

  const findLineByRoutePath = (routePath) =>
    lines.value.find((line) => line.path && line.path === routePath) ||
    lines.value.find((line) => line.id === routePath.split('/').pop());

  const findDirectionByCustomPath = (routePath) => {
    for (const list of Object.values(directionsByLine.value)) {
      const found = (list || []).find((dir) => dir.customPath && dir.customPath === routePath);
      if (found) return found;
    }
    return null;
  };

  const liveCount = computed(() => lines.value.filter((line) => line.status === 'live').length);
  const upcomingCount = computed(() => lines.value.filter((line) => line.status !== 'live').length);

  return {
    lines,
    directionsByLine,
    version,
    loading,
    synced,
    liveCount,
    upcomingCount,
    loadCatalog,
    getLineDirections,
    findLineByRoutePath,
    findDirectionByCustomPath,
  };
}
