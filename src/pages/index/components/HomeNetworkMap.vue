<template>
  <svg
    class="hero-map__svg"
    :viewBox="HERO_NETWORK_VIEW_BOX"
    role="presentation"
    aria-hidden="true"
    focusable="false"
  >
    <g fill="none" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round">
      <path
        v-for="line in HERO_NETWORK_LINES"
        :key="line.id"
        :data-line="line.name"
        :d="line.d"
        :stroke="line.color"
      />
    </g>
    <g fill="#ffffff" stroke="#475569" stroke-width="1.15">
      <circle
        v-for="station in HERO_TRANSFER_STATIONS"
        :key="`${station.x}-${station.y}`"
        :cx="station.x"
        :cy="station.y"
        r="2.9"
      />
    </g>
  </svg>
</template>

<script setup>
import {
  HERO_NETWORK_LINES,
  HERO_NETWORK_VIEW_BOX,
  HERO_TRANSFER_STATIONS,
} from '@/data/hero-network';
</script>
