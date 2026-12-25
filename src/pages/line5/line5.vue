<template>
  <div class="direction-list">
    <DirectionCard
      v-for="item in directions"
      :key="item.titleCn"
      :to="item.to"
      :title-cn="item.titleCn"
      :title-en="item.titleEn"
      color="#C5003E"
    />
  </div>
</template>

<script setup>
import DirectionCard from '@/components/DirectionCard.vue';
import { buildStationLocation } from '@/utils/station-params';

const directions = [
  {
    titleCn: '滘口——黄埔新港',
    titleEn: 'Jiaokou towards Huangpu New Port',
    to: buildStationLocation('/stations/metro', {
      line: '5',
      towards: 'hpxg',
      key1: 'HuangpuNewPort',
      key2: 'JiaokouStart',
    }),
  },
];
</script>
