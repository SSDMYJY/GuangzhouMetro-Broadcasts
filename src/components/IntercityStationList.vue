<template>
  <div>
    <p v-if="loading" class="page-status">报站资源加载中…</p>
    <p v-else-if="errorMessage" class="page-status page-status--error">{{ errorMessage }}</p>
    <p v-if="playerError" class="page-status page-status--error">{{ playerError }}</p>
    <div class="station-list-grid">
      <StationCard
        v-for="(item, index) in stationRes"
        :key="`${item.title}-${index}`"
        :title="`${item.title} ${item.subtitle}`"
        class="station"
      >
        <div>{{ formatZhTitle(item.title) }}</div>
        <div>{{ formatEnSubtitle(item.subtitle) }}</div>
        <div class="btnGroup">
          <button type="button" @click="play(item.src.approach)">报站</button>
          <button type="button" @click="play(item.src.arrived)">到站</button>
          <button type="button" class="stop-play" @click="stop">停止播放</button>
        </div>
      </StationCard>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import StationCard from '@/components/StationCard.vue';
import { useAudioPlayer } from '@/composables/useAudioPlayer';
import { useStationResource } from '@/composables/useStationResource';
import { RESOURCE_INTERCITY_BASE_URL, joinUrl } from '@/utils/env-config';
import { resolveStationParams } from '@/utils/station-params';

const DEFAULT_PARAMS = Object.freeze({
  line: '72',
  key1: 'ZhaoqingToXiaojinkou',
  key2: 'ZhaoqingStart',
  towards: '2xjk',
  isexpress: 'local',
});

const route = useRoute();
const pageParams = computed(() => resolveStationParams(route.query, DEFAULT_PARAMS));
const { stationRes, loading, errorMessage, loadStations } = useStationResource();
const { errorMessage: playerError, play, stop } = useAudioPlayer();

const useMetroStyleText = computed(() => Number(pageParams.value.line) < 70);

const formatZhTitle = (title) =>
  useMetroStyleText.value && title.endsWith('站') ? title : `${title} 站`;

const formatEnSubtitle = (subtitle) => {
  if (useMetroStyleText.value) {
    return subtitle.endsWith('Railway Station') ? subtitle : `${subtitle} Station`;
  }
  return `${subtitle} Railway Station`;
};

onMounted(() => {
  const { line, key1, key2, towards, isexpress } = pageParams.value;
  loadStations(joinUrl(RESOURCE_INTERCITY_BASE_URL, `${line}-${towards}-${isexpress}.json`), [
    key1,
    key2,
  ]);
});
</script>
