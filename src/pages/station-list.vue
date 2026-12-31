<template>
  <div>
    <StationLineMap :stations="stationRes" :line-num="mapLineNum" :line-color="mapLineColor" />
    <p v-if="loading" class="page-status">报站资源加载中…</p>
    <p v-else-if="errorMessage" class="page-status page-status--error">{{ errorMessage }}</p>
    <p v-if="playerError" class="page-status page-status--error">{{ playerError }}</p>
    <div class="station-list-grid">
      <StationCard
        v-for="(item, index) in stationRes"
        :key="item.id || `${item.title}-${index}`"
        :title="`${item.title} ${item.subtitle}`"
      >
        <div>{{ formatZhTitle(item.title) }}</div>
        <div>{{ formatEnSubtitle(item.subtitle) }}</div>
        <div class="btnGroup">
          <button type="button" @click="play(item.src)">播放</button>
          <button type="button" class="stop-play" @click="stop">停止播放</button>
        </div>
      </StationCard>
    </div>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import StationCard from '@/components/StationCard.vue';
import StationLineMap from '@/components/StationLineMap.vue';
import { useAudioPlayer } from '@/composables/useAudioPlayer';
import { useCatalog } from '@/composables/useCatalog';
import { useStationResource } from '@/composables/useStationResource';
import { resolveStationParams } from '@/utils/station-params';
import { INITIAL_DIRECTIONS } from '@/data/initial-directions';

const DEFAULT_PARAMS = Object.freeze({
  line: '3b4',
  key1: 'AirportNToPanyuSquare',
  key2: 'AirportNStart',
  towards: 'apn2pys',
});

const route = useRoute();
const pageParams = computed(() => resolveStationParams(route.query, DEFAULT_PARAMS));
const {
  stationRes,
  lineInfo,
  loading,
  errorMessage,
  loadDirectionStations,
  tryUseInitialStations,
} = useStationResource();
const { lines: catalogLines } = useCatalog();
const { errorMessage: playerError, play, stop } = useAudioPlayer();

const fallbackCatalogLine = computed(
  () =>
    catalogLines.value.find((line) => line.id === lineInfo.value?.id) ||
    catalogLines.value.find((line) => line.id === lineInfo.value?.lineId),
);

const mapLineNum = computed(
  () =>
    String(
      lineInfo.value?.codePrefix ||
        lineInfo.value?.num ||
        lineInfo.value?.emblem ||
        fallbackCatalogLine.value?.codePrefix ||
        fallbackCatalogLine.value?.num ||
        fallbackCatalogLine.value?.emblem ||
        '',
    ) || '',
);
const mapLineColor = computed(
  () => lineInfo.value?.color || fallbackCatalogLine.value?.color || '',
);

const formatZhTitle = (title = '') => (title.endsWith('站') ? title : `${title} 站`);
const formatEnSubtitle = (subtitle = '') =>
  subtitle.endsWith('Railway Station') ? subtitle : `${subtitle} Station`;

watch(
  () => route.query,
  async () => {
    const params = pageParams.value;
    const keywords = [route.query.key1, route.query.key2].filter(
      (value) => typeof value === 'string' && value.trim(),
    );
    const directionId = params.direction
      ? params.direction
      : INITIAL_DIRECTIONS.find((item) => item.id === `dir-${params.line}-${params.towards}`)?.id;
    if (!directionId) return;
    if (tryUseInitialStations(directionId)) return;
    if (typeof window === 'undefined') return;
    await loadDirectionStations(directionId, keywords.length ? keywords : null);
  },
  { immediate: true },
);
</script>
