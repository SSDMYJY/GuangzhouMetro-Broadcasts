<template>
  <div>
    <p v-if="loading" class="page-status">报站资源加载中…</p>
    <p v-else-if="errorMessage" class="page-status page-status--error">{{ errorMessage }}</p>
    <p v-if="playerError" class="page-status page-status--error">{{ playerError }}</p>
    <div class="station-list-grid">
      <StationCard
        v-for="(item, index) in stationRes"
        :key="item.id || `${item.title}-${index}`"
        :title="`${item.title} ${item.subtitle}`"
        class="station"
      >
        <div>{{ formatZhTitle(item.title) }}</div>
        <div>{{ formatEnSubtitle(item.subtitle) }}</div>
        <div class="btnGroup">
          <button type="button" @click="play(audioUrls(item).approach)">报站</button>
          <button type="button" @click="play(audioUrls(item).arrived)">到站</button>
          <button type="button" class="stop-play" @click="stop">停止播放</button>
        </div>
      </StationCard>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import StationCard from '@/components/StationCard.vue';
import { useAudioPlayer } from '@/composables/useAudioPlayer';
import { useStationResource } from '@/composables/useStationResource';
import { resolveStationParams } from '@/utils/station-params';
import { INITIAL_DIRECTIONS } from '@/data/initial-directions';

const DEFAULT_PARAMS = Object.freeze({
  line: '72',
  key1: 'ZhaoqingToXiaojinkou',
  key2: 'ZhaoqingStart',
  towards: '2xjk',
  isexpress: 'local',
});

const route = useRoute();
const pageParams = computed(() => resolveStationParams(route.query, DEFAULT_PARAMS));
const { stationRes, loading, errorMessage, loadDirectionStations, tryUseInitialStations } =
  useStationResource();
const { errorMessage: playerError, play, stop } = useAudioPlayer();

const loadedStyleType = ref('');

const useMetroStyleText = computed(() =>
  loadedStyleType.value ? loadedStyleType.value === 'metro' : Number(pageParams.value.line) < 70,
);

const formatZhTitle = (title = '') => (title.endsWith('站') ? title : `${title} 站`);

const formatEnSubtitle = (subtitle = '') => {
  if (useMetroStyleText.value) {
    return subtitle.endsWith('Railway Station') ? subtitle : `${subtitle} Station`;
  }
  return subtitle.endsWith('Railway Station') ? subtitle : `${subtitle} Railway Station`;
};

const audioUrls = (item) => {
  if (item.src && typeof item.src === 'object') {
    return {
      approach: item.src.approach || item.src.arrived || '',
      arrived: item.src.arrived || item.src.approach || '',
    };
  }
  return { approach: item.src || '', arrived: item.src || '' };
};

watch(
  () => route.query,
  async () => {
    const params = pageParams.value;
    const keywords = [route.query.key1, route.query.key2].filter(
      (value) => typeof value === 'string' && value.trim(),
    );
    const directionId = params.direction
      ? params.direction
      : INITIAL_DIRECTIONS.find((item) => item.id === `dir-${params.line}-${params.towards}`)?.id ||
        'dir-72-local-xjk2zq';
    const prefetchedDirection = tryUseInitialStations(directionId);
    if (prefetchedDirection) {
      loadedStyleType.value = prefetchedDirection.styleType || '';
      return;
    }
    if (typeof window === 'undefined') return;
    if (params.direction) {
      const direction = await loadDirectionStations(directionId, keywords.length ? keywords : null);
      loadedStyleType.value = direction?.styleType || '';
      return;
    }
    loadedStyleType.value = '';
    const legacyDirection = INITIAL_DIRECTIONS.find(
      (item) => item.id === `dir-${params.line}-${params.towards}`,
    );
    if (legacyDirection) {
      await loadDirectionStations(legacyDirection.id, keywords.length ? keywords : null);
      return;
    }
    await loadDirectionStations('dir-72-local-xjk2zq', keywords.length ? keywords : null);
  },
  { immediate: true },
);
</script>
