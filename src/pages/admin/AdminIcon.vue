<template>
  <svg
    class="adm-icon"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-if="name === 'plus'" d="M12 5v14M5 12h14" />
    <template v-else-if="name === 'edit'">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
    </template>
    <template v-else-if="name === 'trash'">
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" />
    </template>
    <path v-else-if="name === 'arrow-up'" d="M12 19V5M5 12l7-7 7 7" />
    <path v-else-if="name === 'arrow-down'" d="M12 5v14M19 12l-7 7-7-7" />
    <template v-else-if="name === 'top'">
      <path d="M12 19V7M6 13l6-6 6 6M5 4h14" />
    </template>
    <path v-else-if="name === 'play'" d="M7 4l13 8-13 8z" />
    <path v-else-if="name === 'stop'" d="M6 6h12v12H6z" />
    <template v-else-if="name === 'refresh'">
      <path d="M20 11a8 8 0 10-2.3 5.7M20 5v6h-6" />
    </template>
    <template v-else-if="name === 'logout'">
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
    </template>
    <template v-else-if="name === 'external'">
      <path d="M14 4h6v6M20 4l-9 9M18 13v6a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h6" />
    </template>
    <path v-else-if="name === 'download'" d="M12 3v12M6 11l6 6 6-6M4 21h16" />
    <path v-else-if="name === 'upload'" d="M12 15V3M6 9l6-6 6 6M4 21h16" />
    <template v-else-if="name === 'copy'">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </template>
    <path v-else-if="name === 'close'" d="M6 6l12 12M18 6L6 18" />
    <template v-else-if="name === 'eye'">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
    </template>
    <path v-else-if="name === 'check'" d="M5 12l4 4L19 6" />
    <template v-else-if="name === 'warning'">
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v4M12 17.5h.01" />
    </template>
    <template v-else-if="name === 'home'">
      <path d="M3 11l9-8 9 8M5 10v10h14V10" />
    </template>
    <template v-else-if="name === 'bell'">
      <path d="M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z" />
      <path d="M10 19a2 2 0 004 0" />
    </template>
    <template v-else-if="name === 'pin'">
      <path d="M20 10c0 5.5-8 12-8 12s-8-6.5-8-12a8 8 0 1116 0z" />
      <circle cx="12" cy="10" r="2.8" />
    </template>
    <path v-else d="M9 6l6 6-6 6" />
  </svg>
</template>

<script setup>
defineProps({
  name: { type: String, default: '' },
  size: { type: [Number, String], default: 16 },
});
</script>
