<template>
  <section class="page-header" aria-labelledby="page-heading">
    <div class="page-header__inner">
      <nav class="breadcrumbs" aria-label="面包屑导航">
        <router-link to="/" class="breadcrumbs__link">首页</router-link>
        <svg
          class="breadcrumbs__sep"
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M9 6l6 6-6 6"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <span class="breadcrumbs__current">{{ sectionLabel }}</span>
        <template v-if="sectionLabel !== title">
          <svg
            class="breadcrumbs__sep"
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M9 6l6 6-6 6"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span class="breadcrumbs__page" aria-current="page">{{ title }}</span>
        </template>
      </nav>

      <div class="page-header__heading">
        <span
          class="page-header__emblem"
          :class="{ 'page-header__emblem--icon': !emblem }"
          :style="emblem ? { backgroundColor: accent, color: accentText } : undefined"
          aria-hidden="true"
        >
          <template v-if="emblem">
            <span class="page-header__emblem-main">{{ emblem }}</span>
            <span v-if="unit" class="page-header__emblem-unit">{{ unit }}</span>
          </template>
          <svg v-else viewBox="0 0 24 24" width="24" height="24" fill="none">
            <path
              d="M6 4h12a2 2 0 012 2v9a3 3 0 01-3 3H7a3 3 0 01-3-3V6a2 2 0 012-2zM4 11h16M8 8h2M14 8h2M8 15h.01M16 15h.01"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </span>

        <div class="page-header__text">
          <h1 id="page-heading" class="page-header__title">{{ title }}</h1>
          <p v-if="subtitle" class="page-header__subtitle">{{ subtitle }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { SECTION_LABELS } from '@/router/route-manifest';

const route = useRoute();

const title = computed(() => route.meta.title || '');
const subtitle = computed(() => route.meta.subtitle || '');
const emblem = computed(() => route.meta.emblem || '');
const unit = computed(() => route.meta.unit || '');
const accent = computed(() => route.meta.accent || '#2563EB');
const accentText = computed(() => route.meta.accentText || '#FFFFFF');
const sectionLabel = computed(
  () => SECTION_LABELS[route.meta.section] || route.meta.section || '页面',
);
</script>
