<template>
  <div class="direction-list">
    <DirectionCard
      v-for="item in directions"
      :key="item.titleCn"
      :to="item.to"
      :title-cn="item.titleCn"
      :title-en="item.titleEn"
      color="#59621D"
    />
  </div>
</template>

<script setup>
import DirectionCard from '@/components/DirectionCard.vue';
import { buildStationLocation } from '@/utils/station-params';

const directions = [
  {
    titleCn: '浔峰岗——广州体育馆',
    titleEn: 'Xunfenggang towards Guangzhou Gymnasium',
    to: buildStationLocation('/stations/metro', {
      line: '12',
      towards: 'ggy',
      key1: 'GuangzhouGymnasium',
      key2: 'XunfenggangStart',
    }),
  },
  {
    titleCn: '二沙岛——大学城南',
    titleEn: 'Ersha Island towards Higher Education Mega Centre S.',
    to: buildStationLocation('/stations/metro', {
      line: '12',
      towards: 'hemcs',
      key1: 'HEMCS',
      key2: 'ErshaIslandStart',
    }),
  },
];
</script>
