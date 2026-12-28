import { createApp, createSSRApp } from 'vue';
import App from './App.vue';
import router from './router';
import { CATALOG_INJECTION_KEY, createCatalogStore } from './composables/useCatalog';
import { STATIONS_INJECTION_KEY } from './composables/useStationResource';
import './styles/main.scss';

const bootstrap = async () => {
  const container = document.getElementById('app');
  const initialData = window.__INITIAL_DATA__ || null;
  const canHydrate = Boolean(initialData && container && container.children.length > 0);

  const app = canHydrate ? createSSRApp(App) : createApp(App);
  if (initialData?.catalog) {
    app.provide(CATALOG_INJECTION_KEY, createCatalogStore(initialData.catalog));
  }
  if (initialData?.stations) {
    app.provide(STATIONS_INJECTION_KEY, initialData.stations);
  }

  app.use(router);
  await router.isReady();
  app.mount('#app');
};

bootstrap().catch((error) => {
  console.error('应用挂载失败：', error);
});
