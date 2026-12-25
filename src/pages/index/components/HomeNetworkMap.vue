<template>
  <svg
    class="hero-map__svg"
    viewBox="0 0 440 292"
    role="presentation"
    aria-hidden="true"
    focusable="false"
  >
    <g
      transform="translate(-113.437 -4.081) scale(0.19246 0.15264)"
      fill="none"
      stroke-width="16"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <g
        v-for="line in HERO_NETWORK_LINES"
        :key="line.id"
        :data-line="line.name"
        :stroke="line.color"
      >
        <template v-for="(segment, index) in line.segments" :key="`${line.id}-${index}`">
          <line
            v-if="segment.type === 'line'"
            :x1="segment.x1"
            :y1="segment.y1"
            :x2="segment.x2"
            :y2="segment.y2"
          />
          <path v-else :d="segment.d" />
        </template>
      </g>
    </g>
  </svg>
</template>

<script setup>
import { HERO_NETWORK_LINES } from '@/data/hero-network';
</script>
