<template>
  <div class="backup-panel">
    <section class="adm-card backup-card">
      <h2 class="adm-card__title">导出全量备份</h2>
      <p class="adm-muted">
        导出当前数据库中的全部线路、方向、全局站点与车站报站配置（含站点换乘关联）为单个 JSON
        文件，建议在大批量修改前先备份一次。
      </p>
      <div style="margin-top: 16px">
        <button
          type="button"
          class="adm-btn adm-btn--primary"
          :disabled="exporting"
          @click="downloadBackup"
        >
          <AdminIcon name="download" />
          {{ exporting ? '正在生成…' : '下载备份 JSON' }}
        </button>
      </div>
    </section>

    <section class="adm-card backup-card">
      <h2 class="adm-card__title">从备份恢复</h2>
      <div class="adm-alert adm-alert--warn">
        <AdminIcon name="warning" />
        <span
          >恢复会用备份文件中的内容整体替换现有的线路、方向、全局站点与车站数据（不影响后台登录密码；旧版无站点列表的备份会自动补建站点关联）。</span
        >
      </div>

      <input
        type="file"
        accept=".json,application/json"
        class="adm-input"
        @change="handleBackupFile"
      />
      <textarea
        v-model="backupText"
        class="adm-textarea"
        style="margin-top: 12px"
        placeholder="也可以在这里直接粘贴备份 JSON 文本…"
      />

      <div v-if="preview" class="adm-alert adm-alert--info" style="margin-top: 12px">
        <span>
          备份摘要：线路 <strong>{{ preview.lines }}</strong> 条、方向
          <strong>{{ preview.directions }}</strong> 个、车站记录
          <strong>{{ preview.stations }}</strong> 条<template v-if="preview.sites !== null"
            >、全局站点 <strong>{{ preview.sites }}</strong> 个</template
          >（导出时间：{{ preview.exportedAt || '未知' }}）
        </span>
      </div>

      <div v-if="errorMessage" class="adm-alert adm-alert--error" style="margin-top: 12px">
        {{ errorMessage }}
      </div>

      <div style="margin-top: 14px" class="adm-actions">
        <button type="button" class="adm-btn" @click="validateBackupText">解析并预览摘要</button>
        <button
          type="button"
          class="adm-btn adm-btn--danger"
          :disabled="!preview || restoring"
          @click="restoreBackup"
        >
          {{ restoring ? '正在恢复…' : '确认覆盖并恢复备份' }}
        </button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import AdminIcon from '../AdminIcon.vue';
import { adminApi } from '@/api/admin-api';

const emit = defineEmits(['notify', 'refresh']);

const exporting = ref(false);
const restoring = ref(false);
const backupText = ref('');
const preview = ref(null);
const errorMessage = ref('');

const buildFilename = () => {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return `gzmtr-broadcast-backup-${stamp}.json`;
};

const downloadBackup = async () => {
  if (typeof window === 'undefined') return;
  exporting.value = true;
  errorMessage.value = '';
  try {
    const data = await adminApi.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildFilename();
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    emit('notify', '备份文件已开始下载');
  } catch (error) {
    errorMessage.value = error?.message || '导出失败';
  } finally {
    exporting.value = false;
  }
};

const parseBackup = (text) => {
  const data = JSON.parse(text);
  if (
    !data ||
    !Array.isArray(data.lines) ||
    !Array.isArray(data.directions) ||
    !Array.isArray(data.stations)
  ) {
    throw new Error('备份文件缺少 lines / directions / stations 数组');
  }
  return {
    data,
    summary: {
      lines: data.lines.length,
      directions: data.directions.length,
      stations: data.stations.length,
      sites: Array.isArray(data.sites) ? data.sites.length : null,
      exportedAt: data.exportedAt,
    },
  };
};

const validateBackupText = () => {
  errorMessage.value = '';
  try {
    const { summary } = parseBackup(backupText.value);
    preview.value = summary;
  } catch (error) {
    preview.value = null;
    errorMessage.value = `备份内容解析失败：${error?.message || '不是有效的 JSON'}`;
  }
};

const handleBackupFile = (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    backupText.value = String(reader.result || '');
    validateBackupText();
  };
  reader.readAsText(file, 'utf-8');
};

const restoreBackup = async () => {
  if (typeof window === 'undefined' || !preview.value) return;
  if (
    !window.confirm(
      `即将用备份覆盖当前全部数据（${preview.value.lines} 条线路、${preview.value.directions} 个方向、${preview.value.stations} 条车站记录）。确定继续吗？`,
    )
  ) {
    return;
  }
  restoring.value = true;
  errorMessage.value = '';
  try {
    const { data } = parseBackup(backupText.value);
    const result = await adminApi.importBackup(data);
    emit(
      'notify',
      `恢复完成：${result.counts.lines} 条线路、${result.counts.directions} 个方向、${result.counts.stations} 条车站记录`,
    );
    await emit('refresh');
  } catch (error) {
    errorMessage.value = error?.message || '恢复失败';
  } finally {
    restoring.value = false;
  }
};
</script>

<style lang="scss" scoped>
.backup-card + .backup-card {
  margin-top: 18px;
}
</style>
