<template>
  <div class="direction-list">
    <DirectionCard
      v-for="item in directions"
      :key="item.titleCn"
      :to="item.to"
      :title-cn="item.titleCn"
      :title-en="item.titleEn"
      color="#F3D03E"
      text-color="#000000"
    />
  </div>
</template>

<script setup>
import DirectionCard from '@/components/DirectionCard.vue';
import { buildStationLocation } from '@/utils/station-params';

const directions = [
  {
    titleCn: '西塱——广州东站',
    titleEn: 'Xilang towards Guangzhou East Railway Station',
    to: buildStationLocation('/stations/metro', {
      line: '1',
      towards: 'gzers',
      key1: 'GuangzhouEastRailwayStation',
      key2: 'XilangStart',
    }),
  },
];
</script>
