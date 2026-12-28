<template>
  <div class="app-shell">
    <AppHeader v-if="!hidePublicHeader" />
    <main class="app-main">
      <PageHeader v-if="showPageHeader" />
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import AppHeader from '@/components/AppHeader.vue';
import PageHeader from '@/components/PageHeader.vue';
import { useCatalog } from '@/composables/useCatalog';

const route = useRoute();
const { loadCatalog } = useCatalog();

const hidePublicHeader = computed(() => Boolean(route.meta.hidePublicHeader));
const showPageHeader = computed(
  () => !hidePublicHeader.value && route.path !== '/' && route.meta.showPageHeader !== false,
);

onMounted(() => {
  loadCatalog();
});
</script>
