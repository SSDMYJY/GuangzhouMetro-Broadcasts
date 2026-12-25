<template>
  <div class="direction-list">
    <DirectionCard
      v-for="item in directions"
      :key="item.titleCn"
      :to="item.to"
      :title-cn="item.titleCn"
      :title-en="item.titleEn"
      color="#CD5228"
    />
  </div>
</template>

<script setup>
import DirectionCard from '@/components/DirectionCard.vue';
import { buildStationLocation } from '@/utils/station-params';

const directions = [
  {
    titleCn: '番禺广场——芳村',
    titleEn: 'Panyu Square towards Fangcun',
    to: buildStationLocation('/stations/suburban', {
      line: '22',
      towards: 'fc',
      key1: 'Fangcun',
      key2: 'PanyuSquareStart',
    }),
  },
  {
    titleCn: '芳村——番禺广场',
    titleEn: 'Fangcun towards Panyu Square',
    to: buildStationLocation('/stations/suburban', {
      line: '22',
      towards: 'pys',
      key1: 'PanyuSquare',
      key2: 'FangcunStart',
    }),
  },
];
</script>
