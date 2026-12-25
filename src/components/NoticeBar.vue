<template>
  <div class="notice-bar" role="status">
    <svg
      class="notice-bar__icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 9v6h4l5 4V5L8 9H4zM17 8.5a5 5 0 010 7M19.5 6a8.5 8.5 0 010 12"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <div class="notice-bar__viewport">
      <div class="notice-bar__track">
        <span class="notice-bar__item">{{ text }}</span>
        <span class="notice-bar__item" aria-hidden="true">{{ text }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  text: {
    type: String,
    required: true,
  },
});
</script>
