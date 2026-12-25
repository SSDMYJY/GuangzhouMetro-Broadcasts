<template>
  <div class="placeholder-page">
    <p class="placeholder-page__title">{{ title }}</p>
    <p class="placeholder-page__desc">{{ description }}</p>
    <router-link v-if="actionTo" class="placeholder-page__link" :to="actionTo">
      {{ actionLabel }}
    </router-link>
  </div>
</template>

<script setup>
defineProps({
  title: {
    type: String,
    default: '线路资源整理中',
  },
  description: {
    type: String,
    default: '该方向的报站资源正在整理补充，感谢关注。',
  },
  actionTo: {
    type: [String, Object],
    default: '',
  },
  actionLabel: {
    type: String,
    default: '查看相关报站',
  },
});
</script>
