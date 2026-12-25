<template>
  <div>
    <p v-if="loading" class="page-status">报站资源加载中…</p>
    <p v-else-if="errorMessage" class="page-status page-status--error">{{ errorMessage }}</p>
    <p v-if="playerError" class="page-status page-status--error">{{ playerError }}</p>
    <div class="station-list-grid">
      <StationCard
        v-for="item in stationRes"
        :key="item.title"
        :title="`${item.title} ${item.subtitle}`"
      >
        <div>{{ item.title }} 站</div>
        <div>{{ item.subtitle }} Station</div>
        <div class="btnGroup">
          <button type="button" @click="play(item.src)">报站</button>
          <button type="button" class="stop-play" @click="stop">停止播放</button>
        </div>
      </StationCard>
    </div>
  </div>
</template>

<script setup>
import { onMounted } from 'vue';
import StationCard from '@/components/StationCard.vue';
import { useAudioPlayer } from '@/composables/useAudioPlayer';
import { useStationResource } from '@/composables/useStationResource';
import { APN2HB_RESOURCE_URL } from '@/utils/env-config';

const keywords = ['AirportNToHaibang', 'HaibangStart'];
const { stationRes, loading, errorMessage, loadStations } = useStationResource();
const { errorMessage: playerError, play, stop } = useAudioPlayer();

onMounted(() => {
  loadStations(APN2HB_RESOURCE_URL, keywords);
});
</script>
