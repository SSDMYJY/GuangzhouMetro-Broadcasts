<template>
  <div class="line-detail-page">
    <template v-if="line">
      <div v-for="group in groups" :key="group.section || '__default__'" class="line-detail-group">
        <h2 v-if="group.section" class="direction-section-title line-detail-section-title">
          {{ group.section }}
        </h2>
        <div class="direction-list">
          <DirectionCard
            v-for="item in group.items"
            :key="item.id"
            :to="directionTo(item)"
            :title-cn="item.titleCn"
            :title-en="item.titleEn"
            :color="line.color || '#00629B'"
            :text-color="line.textColor || '#FFFFFF'"
          />
        </div>
      </div>

      <PlaceholderPage
        v-if="!groups.length"
        :title="`${line.nameZh}报站资源整理中`"
        description="该线路的方向与报站资源正在收集整理，欢迎稍后再来看看。"
        action-to="/"
        action-label="返回首页选择其他线路"
      />
    </template>

    <PlaceholderPage
      v-else
      title="未找到该线路"
      description="该线路可能尚未上线、已被调整路径或仍处于整理阶段。"
      action-to="/"
      action-label="返回首页选择线路"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import DirectionCard from '@/components/DirectionCard.vue';
import PlaceholderPage from '@/components/PlaceholderPage.vue';
import { useCatalog } from '@/composables/useCatalog';
import { buildStationLocation } from '@/utils/station-params';

const route = useRoute();
const router = useRouter();
const { getLineDirections, findLineByRoutePath, findDirectionByCustomPath, loadCatalog } =
  useCatalog();

const line = computed(() => findLineByRoutePath(route.path));

const groups = computed(() => {
  if (!line.value) return [];
  const directions = getLineDirections(line.value.id).filter((item) => item.enabled !== false);
  const map = new Map();
  for (const item of directions) {
    const section = item.section || '';
    if (!map.has(section)) map.set(section, []);
    map.get(section).push(item);
  }
  return Array.from(map.entries()).map(([section, items]) => ({ section, items }));
});

const directionTo = (item) =>
  buildStationLocation(item.styleType === 'intercity' ? '/stations/intercity' : '/stations/metro', {
    direction: item.id,
  });

const redirectCustomPathIfNeeded = () => {
  const matched = findDirectionByCustomPath(route.path);
  if (matched) {
    router.replace({
      ...directionTo(matched),
      query: { ...route.query, ...directionTo(matched).query },
    });
  }
};

onMounted(() => {
  loadCatalog();
  redirectCustomPathIfNeeded();
});

watch(() => route.path, redirectCustomPathIfNeeded);
</script>

<style lang="scss" scoped>
.line-detail-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.line-detail-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.line-detail-section-title {
  margin: 4px 0 0;
  font-size: 1.15rem;
  font-weight: 700;
  color: #1e3a8a;
}
</style>
