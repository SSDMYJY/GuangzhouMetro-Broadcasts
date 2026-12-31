<template>
  <div v-if="stations.length" class="line-map">
    <div class="line-map__track">
      <div
        v-for="(item, index) in stations"
        :key="`${item.title}-${index}`"
        class="line-map__station"
        :class="{ 'line-map__station--active': index === 0 }"
      >
        <div class="line-map__labels">
          <span class="line-map__title">{{ item.title }}</span>
          <span class="line-map__subtitle">{{ item.subtitle }}</span>
        </div>
        <div class="line-map__rail">
          <div v-if="index < stations.length - 1" class="line-map__connector" />
          <div class="line-map__dot" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  stations: {
    type: Array,
    default: () => [],
  },
});
</script>
