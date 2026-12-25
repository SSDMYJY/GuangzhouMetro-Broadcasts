<template>
  <section class="station-card">
    <h2 class="station-card__title">{{ title }}</h2>
    <div class="station-content">
      <slot />
    </div>
  </section>
</template>

<script setup>
defineProps({
  title: {
    type: String,
    required: true,
  },
});
</script>
