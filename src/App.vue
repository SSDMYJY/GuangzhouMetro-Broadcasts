<template>
  <div class="app-shell">
    <AppHeader />
    <main class="app-main">
      <PageHeader v-if="showPageHeader" />
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppHeader from '@/components/AppHeader.vue';
import PageHeader from '@/components/PageHeader.vue';

const route = useRoute();
const showPageHeader = computed(() => route.path !== '/' && route.meta.showPageHeader !== false);
</script>
