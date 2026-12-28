<template>
  <div>
    <StationLineMap :stations="stationRes" />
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
import { useStationResource } from '@/composables/useStationResource';
import { RESOURCE_BASE_URL, joinUrl } from '@/utils/env-config';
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
const { stationRes, loading, errorMessage, loadStations, loadDirectionStations } =
  useStationResource();
const { errorMessage: playerError, play, stop } = useAudioPlayer();

const formatZhTitle = (title = '') => (title.endsWith('站') ? title : `${title} 站`);
const formatEnSubtitle = (subtitle = '') =>
  subtitle.endsWith('Railway Station') ? subtitle : `${subtitle} Station`;

watch(
  () => route.query,
  async () => {
    if (typeof window === 'undefined') return;
    const params = pageParams.value;
    const keywords = [route.query.key1, route.query.key2].filter(
      (value) => typeof value === 'string' && value.trim(),
    );
    if (params.direction) {
      await loadDirectionStations(params.direction, keywords.length ? keywords : null);
      return;
    }
    const legacyDirection = INITIAL_DIRECTIONS.find(
      (item) => item.id === `dir-${params.line}-${params.towards}`,
    );
    if (legacyDirection) {
      await loadDirectionStations(legacyDirection.id, keywords.length ? keywords : null);
      return;
    }
    if (RESOURCE_BASE_URL) {
      await loadStations(joinUrl(RESOURCE_BASE_URL, `${params.line}-${params.towards}.json`), [
        params.key1,
        params.key2,
      ]);
    }
  },
  { immediate: true },
);
</script>
