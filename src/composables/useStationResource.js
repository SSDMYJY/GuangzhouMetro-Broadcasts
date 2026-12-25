import { ref } from 'vue';
import { fetchStationResource } from '@/utils/station-resource';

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

  return { stationRes, loading, errorMessage, loadStations };
}
