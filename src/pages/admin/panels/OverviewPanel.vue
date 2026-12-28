<template>
  <div class="overview-panel">
    <div class="stat-grid">
      <div v-for="card in statCards" :key="card.label" class="stat-card adm-card">
        <p class="stat-card__label">{{ card.label }}</p>
        <p class="stat-card__value">{{ card.value }}</p>
        <p class="adm-muted stat-card__hint">{{ card.hint }}</p>
      </div>
    </div>

    <div class="overview-grid">
      <section class="adm-card">
        <h2 class="adm-card__title">快速开始</h2>
        <p class="adm-muted">按以下三步完成一条新线路的上线：</p>
        <div class="steps">
          <button type="button" class="step-item" @click="$emit('switch-tab', 'lines')">
            <span class="step-num">1</span>
            <span>
              <strong>新建线路</strong>
              <small>填写名称、编号、主题色，状态设为「已上线」并保存路径</small>
            </span>
          </button>
          <button type="button" class="step-item" @click="$emit('switch-tab', 'directions')">
            <span class="step-num">2</span>
            <span>
              <strong>添加方向卡片</strong>
              <small>例如「机场北——海傍」，选择单音频或报站/到站双音频样式</small>
            </span>
          </button>
          <button type="button" class="step-item" @click="$emit('switch-tab', 'stations')">
            <span class="step-num">3</span>
            <span>
              <strong>录入车站与音频链接</strong>
              <small>逐站添加或批量导入音频，保存时按中文站名自动创建并关联全局站点</small>
            </span>
          </button>
        </div>
      </section>

      <section class="adm-card">
        <h2 class="adm-card__title">生效说明</h2>
        <ul class="tips-list">
          <li>
            保存后数据立即写入 Cloudflare D1，前台首页与线路页自动拉取最新目录，无需重新构建部署。
          </li>
          <li>
            「整理中（upcoming）」状态的线路在首页显示为灰色不可点击卡片；改为「已上线（live）」后开放点击。
          </li>
          <li>「启用」开关控制该条记录是否对前台公开；禁用的内容仍保留在数据库中，可随时恢复。</li>
          <li>
            后台地址
            <code>/admin</code> 已设置禁止搜索引擎索引，建议定期在「备份与恢复」导出全量备份。
          </li>
        </ul>
        <div class="overview-actions">
          <router-link to="/" target="_blank" class="adm-btn">打开前台首页预览</router-link>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  catalog: {
    type: Object,
    default: () => ({
      lines: [],
      directions: [],
      summary: { lines: 0, directions: 0, stations: 0, sites: 0 },
    }),
  },
  loading: { type: Boolean, default: false },
});

defineEmits(['switch-tab']);

const liveLineCount = computed(
  () => props.catalog.lines.filter((line) => line.status === 'live').length,
);

const statCards = computed(() => [
  {
    label: '线路总数',
    value: props.catalog.summary?.lines ?? props.catalog.lines.length,
    hint: `${liveLineCount.value} 条已上线 · ${props.catalog.lines.length - liveLineCount.value} 条整理中`,
  },
  {
    label: '方向卡片',
    value: props.catalog.summary?.directions ?? props.catalog.directions.length,
    hint: '每条线路下的方向或分支入口',
  },
  {
    label: '车站报站条目',
    value: props.catalog.summary?.stations ?? 0,
    hint: '按方向管理的站点与音频链接，可手动改绑站点',
  },
  {
    label: '全局站点',
    value: props.catalog.summary?.sites ?? 0,
    hint: '跨线路识别同一物理车站，为线路图换乘做准备',
  },
]);
</script>

<style lang="scss" scoped>
.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 20px;
}

@media (max-width: 1200px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.stat-card__label {
  margin: 0;
  font-size: 0.86rem;
  color: #64748b;
}

.stat-card__value {
  margin: 8px 0 6px;
  font-size: 2rem;
  font-weight: 700;
  color: #0f172a;
}

.stat-card__hint {
  margin: 0;
}

.overview-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.steps {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
}

.step-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  padding: 12px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #f8fafc;
  text-align: left;
  cursor: pointer;
}

.step-item:hover {
  border-color: #93c5fd;
  background: #eff6ff;
}

.step-num {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #1d4ed8;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  flex-shrink: 0;
}

.step-item strong {
  display: block;
  font-size: 0.92rem;
  color: #0f172a;
}

.step-item small {
  display: block;
  margin-top: 3px;
  color: #64748b;
  font-size: 0.8rem;
  line-height: 1.5;
}

.tips-list {
  margin: 12px 0 0;
  padding-left: 18px;
  color: #334155;
  font-size: 0.88rem;
  line-height: 1.75;
}

.overview-actions {
  margin-top: 18px;
}

@media (max-width: 900px) {
  .stat-grid,
  .overview-grid {
    grid-template-columns: 1fr;
  }
}
</style>
