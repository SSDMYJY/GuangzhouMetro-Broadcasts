<template>
  <div class="intercity-page">
    <h2 class="direction-section-title train-type-local">站站停</h2>
    <div class="direction-list">
      <DirectionCard
        v-for="(item, index) in localDirections"
        :key="`local-${index}`"
        :to="item.to"
        :title-cn="item.titleCn"
        :title-en="item.titleEn"
        color="#2A5AA6"
        :disabled="item.disabled"
      />
    </div>

    <h2 class="direction-section-title train-type-express">快车</h2>
    <div class="direction-list">
      <DirectionCard
        v-for="(item, index) in expressDirections"
        :key="`express-${index}`"
        :to="item.to"
        :title-cn="item.titleCn"
        :title-en="item.titleEn"
        color="#2A5AA6"
        :disabled="item.disabled"
      />
    </div>
  </div>
</template>

<script setup>
import DirectionCard from '@/components/DirectionCard.vue';

const toPanyu = {
  titleCn: '小金口——番禺',
  titleEn: 'Xiaojinkou Railway Station towards Panyu Railway Station',
  disabled: true,
};
const toFoshanxi = {
  titleCn: '小金口——佛山西',
  titleEn: 'Xiaojinkou Railway Station towards Foshanxi Railway Station',
  disabled: true,
};
const toZhaoqing = (to) => ({
  titleCn: '小金口——肇庆',
  titleEn: 'Xiaojinkou Railway Station towards Zhaoqing Railway Station',
  to,
});

const localDirections = [
  toPanyu,
  toFoshanxi,
  toZhaoqing('/intercity/guangzhou-zhaoqing/xiaojinkou-zhaoqing'),
];

const expressDirections = [
  toPanyu,
  toFoshanxi,
  toZhaoqing('/intercity/guangzhou-zhaoqing/xiaojinkou-zhaoqing/express'),
];
</script>

<style lang="scss" scoped>
.train-type-local {
  color: #c62828;
}

.train-type-express {
  color: #2e7d32;
}
</style>
