<template>
  <div class="admin-layout">
    <header class="admin-topbar">
      <div class="admin-topbar__left">
        <router-link to="/" class="admin-topbar__brand">广佛地铁报站</router-link>
        <span class="admin-topbar__divider" aria-hidden="true">/</span>
        <span class="admin-topbar__section">后台管理</span>
      </div>
      <div class="admin-topbar__actions">
        <button
          type="button"
          class="adm-btn adm-btn--sm"
          :disabled="loading"
          @click="refreshCatalog"
        >
          <AdminIcon name="refresh" />
          {{ loading ? '同步中…' : '刷新数据' }}
        </button>
        <router-link to="/" class="adm-btn adm-btn--sm" target="_blank">
          <AdminIcon name="external" />
          查看前台
        </router-link>
        <button type="button" class="adm-btn adm-btn--sm" @click="$emit('logout')">
          <AdminIcon name="logout" />
          退出登录
        </button>
      </div>
    </header>

    <div class="admin-body">
      <aside class="admin-sidebar" aria-label="后台功能导航">
        <router-link
          v-for="tab in tabs"
          :key="tab.key"
          :to="`/admin/${tab.key}`"
          class="admin-nav-item"
          :class="{ 'admin-nav-item--active': activeTab === tab.key }"
        >
          <AdminIcon :name="tab.icon" />
          <span>{{ tab.label }}</span>
        </router-link>
      </aside>

      <main class="admin-content">
        <div v-if="toastMessage" class="adm-alert adm-alert--success" role="status">
          <AdminIcon name="check" />
          <span>{{ toastMessage }}</span>
        </div>
        <div v-if="loadError" class="adm-alert adm-alert--error" role="alert">
          <AdminIcon name="warning" />
          <span>{{ loadError }}</span>
        </div>

        <OverviewPanel
          v-if="activeTab === 'overview'"
          :catalog="catalog"
          :loading="loading"
          @switch-tab="switchTab"
        />
        <NoticePanel
          v-else-if="activeTab === 'notice'"
          :catalog="catalog"
          @notify="showToast"
          @refresh="onDataChanged"
        />
        <LinesPanel
          v-else-if="activeTab === 'lines'"
          :catalog="catalog"
          :loading="loading"
          @refresh="onDataChanged"
          @notify="showToast"
        />
        <DirectionsPanel
          v-else-if="activeTab === 'directions'"
          :catalog="catalog"
          :loading="loading"
          @refresh="onDataChanged"
          @notify="showToast"
          @manage-stations="openStations"
        />
        <StationsPanel
          v-else-if="activeTab === 'stations'"
          :catalog="catalog"
          :preferred-direction-id="preferredDirectionId"
          @notify="showToast"
          @refresh="onDataChanged"
          @manage-sites="openSiteNumbers"
        />
        <SitesPanel
          v-else-if="activeTab === 'sites'"
          :catalog="catalog"
          :preferred-number-line-id="preferredNumberLineId"
          @notify="showToast"
          @refresh="onDataChanged"
          @manage-direction="openStations"
        />
        <BackupPanel
          v-else-if="activeTab === 'backup'"
          @notify="showToast"
          @refresh="onDataChanged"
        />
      </main>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AdminIcon from './AdminIcon.vue';
import OverviewPanel from './panels/OverviewPanel.vue';
import NoticePanel from './panels/NoticePanel.vue';
import LinesPanel from './panels/LinesPanel.vue';
import DirectionsPanel from './panels/DirectionsPanel.vue';
import StationsPanel from './panels/StationsPanel.vue';
import SitesPanel from './panels/SitesPanel.vue';
import BackupPanel from './panels/BackupPanel.vue';
import { ADMIN_TABS } from './tabs';
import { adminApi } from '@/api/admin-api';
import { useCatalog } from '@/composables/useCatalog';

defineEmits(['logout']);

const route = useRoute();
const router = useRouter();
const tabs = ADMIN_TABS;

const activeTab = computed(() => String(route.params.tab || 'overview'));
const preferredDirectionId = computed(() =>
  typeof route.query.direction === 'string' ? route.query.direction : '',
);
const preferredNumberLineId = computed(() =>
  typeof route.query.numbers === 'string' ? route.query.numbers : '',
);
const catalog = ref({
  lines: [],
  directions: [],
  summary: { lines: 0, directions: 0, stations: 0, sites: 0 },
});
const loading = ref(false);
const loadError = ref('');
const toastMessage = ref('');
let toastTimer = null;

const { loadCatalog: refreshPublicCatalog } = useCatalog();

const loadCatalogData = async () => {
  loading.value = true;
  loadError.value = '';
  try {
    catalog.value = await adminApi.getCatalog();
  } catch (error) {
    loadError.value = error?.message || '加载后台数据失败';
  } finally {
    loading.value = false;
  }
};

const refreshCatalog = () => loadCatalogData();

const onDataChanged = async () => {
  await Promise.all([loadCatalogData(), refreshPublicCatalog({ force: true })]);
};

const showToast = (message) => {
  toastMessage.value = message || '';
  if (toastTimer) clearTimeout(toastTimer);
  if (message) {
    toastTimer = setTimeout(() => {
      toastMessage.value = '';
    }, 3500);
  }
};

const switchTab = (key) => {
  if (activeTab.value !== key) {
    router.push(`/admin/${key}`);
  }
};

const openStations = (directionId) => {
  router.push({
    path: '/admin/stations',
    query: directionId ? { direction: directionId } : {},
  });
};

const openSiteNumbers = (payload) => {
  const lineId = payload?.openNumbers ? payload.lineId || '' : '';
  router.push({
    path: '/admin/sites',
    query: lineId ? { numbers: lineId } : {},
  });
};

onMounted(() => {
  loadCatalogData();
  refreshPublicCatalog({ force: true });
});

onUnmounted(() => {
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<style lang="scss" scoped>
.admin-topbar {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 24px;
  background: #0f1f3d;
  color: #ffffff;
}

.admin-topbar__left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.admin-topbar__brand {
  color: #ffffff;
  text-decoration: none;
  font-weight: 700;
  font-size: 1.05rem;
}

.admin-topbar__divider {
  opacity: 0.5;
}

.admin-topbar__section {
  font-size: 0.95rem;
  opacity: 0.9;
}

.admin-topbar__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.admin-body {
  display: flex;
  align-items: flex-start;
  max-width: 1560px;
  margin: 0 auto;
  padding: 24px;
  gap: 24px;
}

.admin-sidebar {
  width: 200px;
  flex-shrink: 0;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  position: sticky;
  top: 88px;
}

.admin-nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 11px 14px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: #334155;
  font-size: 0.92rem;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  text-decoration: none;
}

.admin-nav-item:hover {
  background: #f1f5f9;
}

.admin-nav-item--active,
.admin-nav-item--active:hover {
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 600;
}

.admin-content {
  flex: 1;
  min-width: 0;
}

@media (max-width: 900px) {
  .admin-topbar {
    padding: 10px 14px;
    gap: 10px;
  }

  .admin-topbar__brand {
    font-size: 0.98rem;
  }

  .admin-topbar__section {
    font-size: 0.86rem;
  }

  .admin-topbar__actions {
    width: 100%;
    gap: 6px;
  }

  .admin-body {
    flex-direction: column;
    align-items: stretch;
    padding: 12px 12px calc(20px + env(safe-area-inset-bottom));
    gap: 12px;
  }

  /* 侧栏在手机上变成一排可横向滑动的胶囊，隐藏滚动条 */
  .admin-sidebar {
    width: auto;
    position: static;
    flex-direction: row;
    gap: 6px;
    padding: 6px;
    border-radius: 12px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }

  .admin-sidebar::-webkit-scrollbar {
    display: none;
  }

  .admin-nav-item {
    width: auto;
    min-height: 40px;
    padding: 8px 13px;
    border-radius: 999px;
    font-size: 0.87rem;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .admin-nav-item--active {
    background: #eff6ff;
    box-shadow: inset 0 0 0 1px #bfdbfe;
  }

  .admin-content:deep(.adm-alert) {
    margin-bottom: 10px;
  }
}
</style>
