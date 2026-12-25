<template>
  <div class="direction-list">
    <DirectionCard
      v-for="item in directions"
      :key="item.titleCn"
      :to="item.to"
      :title-cn="item.titleCn"
      :title-en="item.titleEn"
      color="#ECA154"
    />
  </div>
</template>

<script setup>
import DirectionCard from '@/components/DirectionCard.vue';
import { buildStationLocation } from '@/utils/station-params';

const directions = [
  {
    titleCn: '机场北——番禺广场',
    titleEn: 'Airport N. towards Panyu Square',
    to: buildStationLocation('/stations/metro', {
      line: '3b4',
      towards: 'apn2pys',
      key1: 'AirportNToPanyuSquare',
      key2: 'AirportNStart',
    }),
  },
  {
    titleCn: '机场北——海傍',
    titleEn: 'Airport N. towards Haibang',
    to: buildStationLocation('/stations/metro', {
      line: '3b4',
      towards: 'apn2hb',
      key1: 'AirportNToHaibang',
      key2: 'HaibangStart',
    }),
  },
];
</script>
