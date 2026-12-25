<template>
  <div class="direction-list">
    <DirectionCard
      v-for="item in directions"
      :key="item.titleCn"
      :to="item.to"
      :title-cn="item.titleCn"
      :title-en="item.titleEn"
      color="#7D9CC0"
      text-color="#000000"
    />
  </div>
</template>

<script setup>
import DirectionCard from '@/components/DirectionCard.vue';
import { buildStationLocation } from '@/utils/station-params';

const directions = [
  {
    titleCn: '西塱——杨箕东',
    titleEn: 'Xilang towards Yangji East',
    to: buildStationLocation('/stations/metro', {
      line: '10',
      towards: 'yje',
      key1: 'YangjiEast',
      key2: 'XilangStart',
    }),
  },
  {
    titleCn: '杨箕东——西塱',
    titleEn: 'Yangji East towards Xilang',
    to: buildStationLocation('/stations/metro', {
      line: '10',
      towards: 'xl',
      key1: 'Xilang',
      key2: 'YangjiEastStart',
    }),
  },
];
</script>
