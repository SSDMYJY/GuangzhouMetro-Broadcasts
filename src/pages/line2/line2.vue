<template>
  <div class="direction-list">
    <DirectionCard
      v-for="item in directions"
      :key="item.titleCn"
      :to="item.to"
      :title-cn="item.titleCn"
      :title-en="item.titleEn"
      color="#00629B"
    />
  </div>
</template>

<script setup>
import DirectionCard from '@/components/DirectionCard.vue';
import { buildStationLocation } from '@/utils/station-params';

const directions = [
  {
    titleCn: '嘉禾望岗——广州南站',
    titleEn: 'Jiahewanggang towards Guangzhou South Railway Station',
    to: buildStationLocation('/stations/metro', {
      line: '2',
      towards: 'gzsrs',
      key1: 'GuangzhouSouthRailwayStation',
      key2: 'JiahewanggangStart',
    }),
  },
];
</script>
