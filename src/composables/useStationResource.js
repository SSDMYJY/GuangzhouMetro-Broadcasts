import { getCurrentInstance, inject, ref } from 'vue';
import { fetchStationResource } from '@/utils/station-resource';
import { fetchPublicDirectionStations } from '@/api/catalog-api';

export const STATIONS_INJECTION_KEY = Symbol('gzmtr-initial-stations');

export function useStationResource() {
  const initialPayload = getCurrentInstance() ? inject(STATIONS_INJECTION_KEY, null) : null;
  const hasPrefetched = Boolean(initialPayload && initialPayload.directionId);
  const stationRes = ref(hasPrefetched ? initialPayload.items || [] : []);
  const lineInfo = ref(hasPrefetched ? initialPayload.line || null : null);
  const loading = ref(false);
  const errorMessage = ref(
    hasPrefetched && !(initialPayload.items || []).length ? '当前方向暂未录入报站数据' : '',
  );
  let prefetchedConsumed = false;

  // 若服务端已为当前方向预取车站列表，首次（含 SSR 与水合）直接复用，跳过重复请求。
  const tryUseInitialStations = (directionId) => {
    if (!hasPrefetched || prefetchedConsumed || !directionId) return null;
    if (initialPayload.directionId !== directionId) return null;
    prefetchedConsumed = true;
    stationRes.value = initialPayload.items || [];
    lineInfo.value = initialPayload.line || null;
    errorMessage.value = stationRes.value.length ? '' : '当前方向暂未录入报站数据';
    loading.value = false;
    return initialPayload.direction || { styleType: '' };
  };

  const loadStations = async (url, keywords = null) => {
    loading.value = true;
    errorMessage.value = '';
    try {
      const result = await fetchStationResource(url, keywords);
      stationRes.value = result;
      if (!result.length) {
        errorMessage.value = '当前方向暂未找到匹配的报站资源';
      }
    } catch (error) {
      stationRes.value = [];
      errorMessage.value = '报站资源加载失败，请检查网络后刷新重试';
      console.error('Error fetching station resources:', error);
    } finally {
      loading.value = false;
    }
  };

  const loadDirectionStations = async (directionId, keywords = null) => {
    loading.value = true;
    errorMessage.value = '';
    try {
      const data = await fetchPublicDirectionStations(directionId, keywords);
      const list = Array.isArray(data?.stationRes) ? data.stationRes : [];
      stationRes.value = list;
      lineInfo.value = data?.line || null;
      if (!list.length) {
        errorMessage.value = '当前方向暂未录入报站数据';
      }
      return data?.direction || null;
    } catch (error) {
      stationRes.value = [];
      lineInfo.value = null;
      errorMessage.value = error?.message || '报站资源加载失败，请检查网络后刷新重试';
    } finally {
      loading.value = false;
    }
    return null;
  };

  return {
    stationRes,
    lineInfo,
    loading,
    errorMessage,
    loadStations,
    loadDirectionStations,
    tryUseInitialStations,
  };
}
