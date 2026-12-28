import { ref } from 'vue';
import { fetchStationResource } from '@/utils/station-resource';
import { fetchPublicDirectionStations } from '@/api/catalog-api';

export function useStationResource() {
  const stationRes = ref([]);
  const loading = ref(false);
  const errorMessage = ref('');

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
      if (!list.length) {
        errorMessage.value = '当前方向暂未录入报站数据';
      }
      return data?.direction || null;
    } catch (error) {
      stationRes.value = [];
      errorMessage.value = error?.message || '报站资源加载失败，请检查网络后刷新重试';
    } finally {
      loading.value = false;
    }
    return null;
  };

  return { stationRes, loading, errorMessage, loadStations, loadDirectionStations };
}
