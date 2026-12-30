<template>
  <router-link
    v-if="to && !disabled"
    class="direction-card"
    :to="to"
    :style="{ backgroundColor: color, color: textColor }"
  >
    <span class="direction-card__cn">{{ titleCn }}</span>
    <span class="direction-card__en">{{ titleEn }}</span>
  </router-link>
  <div
    v-else
    class="direction-card"
    :class="{ 'direction-card--disabled': disabled }"
    :style="{ backgroundColor: color, color: textColor }"
  >
    <span class="direction-card__cn">{{ titleCn }}</span>
    <span class="direction-card__en">{{ titleEn }}</span>
  </div>
</template>

<script setup>
defineProps({
  to: {
    type: [String, Object],
    default: '',
  },
  titleCn: {
    type: String,
    required: true,
  },
  titleEn: {
    type: String,
    default: '',
  },
  color: {
    type: String,
    default: '#00629B',
  },
  textColor: {
    type: String,
    default: '#FFFFFF',
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});
</script>
