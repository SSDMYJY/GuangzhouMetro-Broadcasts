<template>
  <div class="notice-panel">
    <section class="adm-card">
      <h2 class="adm-card__title">首页公告条</h2>
      <p class="adm-muted">
        首页顶部的滚动公告条支持在这里自定义文案与显隐；保存后前台刷新即可生效。
      </p>

      <div v-if="errorMessage" class="adm-alert adm-alert--error" style="margin-top: 14px">
        <AdminIcon name="warning" />
        <span>{{ errorMessage }}</span>
      </div>

      <div class="notice-form">
        <label class="adm-check-row">
          <input v-model="form.enabled" type="checkbox" />
          <span>在首页显示公告条</span>
        </label>

        <div class="adm-field">
          <label class="adm-field__label" for="home-notice-content">公告内容</label>
          <textarea
            id="home-notice-content"
            v-model="form.content"
            class="adm-textarea notice-textarea"
            maxlength="200"
            placeholder="留空时自动显示已上线线路提示文案"
          ></textarea>
          <span class="adm-field__hint">
            最多 200 个字符；留空时自动沿用「欢迎投稿更多线路！目前已上线……」提示文案。
          </span>
        </div>

        <div class="adm-alert adm-alert--info notice-preview" role="status">
          <AdminIcon name="bell" />
          <span v-if="previewText">首页公告条预览：{{ previewText }}</span>
          <span v-else>公告条当前已关闭，不会在首页显示。</span>
        </div>

        <div class="adm-actions">
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="saving || loading"
            @click="saveNotice"
          >
            <AdminIcon name="check" />
            {{ saving ? '正在保存…' : '保存公告设置' }}
          </button>
          <button type="button" class="adm-btn" :disabled="saving || loading" @click="loadNotice">
            <AdminIcon name="refresh" />
            {{ loading ? '正在读取…' : '重新读取' }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import AdminIcon from '../AdminIcon.vue';
import { adminApi } from '@/api/admin-api';

const props = defineProps({
  catalog: {
    type: Object,
    default: () => ({ lines: [] }),
  },
});

const emit = defineEmits(['notify', 'refresh']);

const form = ref({ content: '', enabled: true });
const loading = ref(false);
const saving = ref(false);
const errorMessage = ref('');

const autoText = computed(() => {
  const lines = Array.isArray(props.catalog?.lines) ? props.catalog.lines : [];
  const liveMetroNumbers = lines
    .filter((line) => line.category === 'metro' && line.status === 'live' && line.num)
    .map((line) => line.num);
  const liveIntercityNames = lines
    .filter((line) => line.category === 'intercity' && line.status === 'live')
    .map((line) => line.nameZh);
  const metroPart = liveMetroNumbers.length ? `${liveMetroNumbers.join('、')} 号线` : '';
  const parts = [metroPart, ...liveIntercityNames].filter(Boolean);
  return `欢迎投稿更多线路！目前已上线 ${parts.join('及') || '多条线路'}，更多线路持续整理中。`;
});

const previewText = computed(() => {
  if (!form.value.enabled) return '';
  return form.value.content.trim() || autoText.value;
});

const applyNotice = (notice) => {
  form.value = {
    content: notice?.content || '',
    enabled: notice?.enabled !== false,
  };
};

const loadNotice = async () => {
  loading.value = true;
  errorMessage.value = '';
  try {
    const data = await adminApi.getNotice();
    applyNotice(data?.notice);
  } catch (error) {
    errorMessage.value = error?.message || '读取公告设置失败';
  } finally {
    loading.value = false;
  }
};

const saveNotice = async () => {
  saving.value = true;
  errorMessage.value = '';
  try {
    const data = await adminApi.updateNotice({
      content: form.value.content,
      enabled: form.value.enabled,
    });
    applyNotice(data?.notice);
    emit('notify', '首页公告已保存');
    emit('refresh');
  } catch (error) {
    errorMessage.value = error?.message || '保存公告设置失败';
  } finally {
    saving.value = false;
  }
};

onMounted(loadNotice);
</script>

<style lang="scss" scoped>
.notice-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 16px;
}

.notice-textarea {
  min-height: 96px;
  font-family: inherit;
  font-size: 0.92rem;
}

.notice-preview {
  margin-bottom: 0;
  word-break: break-word;
}
</style>
