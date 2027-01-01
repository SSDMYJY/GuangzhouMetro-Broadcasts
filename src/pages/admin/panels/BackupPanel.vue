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

    <!-- 初始覆盖确认弹窗 -->
    <div v-if="confirmModalOpen" class="adm-modal-mask" @click.self="closeConfirmModal">
      <div class="adm-modal" role="dialog" aria-modal="true" aria-label="确认覆盖并恢复备份">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">确认覆盖并恢复备份</h2>
          <button
            type="button"
            class="adm-icon-btn"
            aria-label="关闭"
            :disabled="restoring"
            @click="closeConfirmModal"
          >
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <p>
            即将用当前备份覆盖数据库中的全部数据（<strong>{{ preview?.lines || 0 }}</strong>
            条线路、 <strong>{{ preview?.directions || 0 }}</strong> 个方向、
            <strong>{{ preview?.stations || 0 }}</strong> 条车站记录）。确定继续吗？
          </p>
          <p class="adm-muted">
            若备份中存在重复的站点编号，系统会列出冲突明细并再次询问是否覆盖，不会只报错退出。
          </p>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" :disabled="restoring" @click="closeConfirmModal">
            取消
          </button>
          <button
            type="button"
            class="adm-btn adm-btn--danger"
            :disabled="restoring"
            @click="performRestore(false)"
          >
            {{ restoring ? '正在恢复…' : '确认覆盖并恢复' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 编号冲突处理弹窗 -->
    <div v-if="conflictModalOpen" class="adm-modal-mask" @click.self="closeConflictModal">
      <div class="adm-modal" role="dialog" aria-modal="true" aria-label="备份存在站点编号冲突">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">备份存在站点编号冲突</h2>
          <button
            type="button"
            class="adm-icon-btn"
            aria-label="关闭"
            :disabled="restoring"
            @click="closeConflictModal"
          >
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div class="adm-alert adm-alert--warn">
            <AdminIcon name="warning" />
            <span>{{ conflictInfo.message }}</span>
          </div>
          <p class="adm-muted">
            共检测到 <strong>{{ conflictInfo.count }}</strong> 处冲突<template
              v-if="conflictInfo.items.length < conflictInfo.count"
              >（以下显示前 {{ conflictInfo.items.length }} 项）</template
            >，现有数据尚未被修改：
          </p>
          <ul class="backup-conflict-list">
            <li v-for="(item, index) in conflictInfo.items" :key="`${item.type}-${index}`">
              {{ item.message }}
            </li>
          </ul>
          <div class="adm-alert adm-alert--info" style="margin-top: 12px">
            <div>
              选择「覆盖并恢复」后的处理方式：
              <ul class="backup-tip-list">
                <li>
                  同一线路内重复的站点编号：自动顺延分配为不重复的新编号，站名与关联保持不变；
                </li>
                <li>同一站点的多条编号映射：以最后一条记录为准；</li>
                <li>现有数据：仍会被备份内容整体替换覆盖。</li>
              </ul>
            </div>
          </div>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" :disabled="restoring" @click="closeConflictModal">
            暂不覆盖
          </button>
          <button
            type="button"
            class="adm-btn adm-btn--danger"
            :disabled="restoring"
            @click="performRestore(true)"
          >
            {{ restoring ? '正在覆盖恢复…' : '覆盖并恢复' }}
          </button>
        </div>
      </div>
    </div>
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
const confirmModalOpen = ref(false);
const conflictModalOpen = ref(false);
const conflictInfo = ref({ message: '', items: [], count: 0 });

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

const restoreBackup = () => {
  if (typeof window === 'undefined' || !preview.value || restoring.value) return;
  errorMessage.value = '';
  confirmModalOpen.value = true;
};

const closeConfirmModal = () => {
  if (restoring.value) return;
  confirmModalOpen.value = false;
};

const closeConflictModal = () => {
  if (restoring.value) return;
  conflictModalOpen.value = false;
  // 用户取消覆盖时不留下“只报错”的红字，明确保持现状
  errorMessage.value = '';
};

const performRestore = async (overwriteConflicts = false) => {
  if (typeof window === 'undefined' || !preview.value || restoring.value) return;
  restoring.value = true;
  errorMessage.value = '';
  try {
    const { data } = parseBackup(backupText.value);
    const payload = overwriteConflicts ? { ...data, overwriteConflicts: true } : data;
    const result = await adminApi.importBackup(payload);
    confirmModalOpen.value = false;
    conflictModalOpen.value = false;
    emit(
      'notify',
      `恢复完成：${result.counts.lines} 条线路、${result.counts.directions} 个方向、${result.counts.stations} 条车站记录${
        overwriteConflicts ? '（冲突编号已自动顺延调整）' : ''
      }`,
    );
    await emit('refresh');
  } catch (error) {
    confirmModalOpen.value = false;
    const conflictData = error?.data;
    if (error?.status === 409 && conflictData && conflictData.code === 'BACKUP_NUMBER_CONFLICT') {
      const items = Array.isArray(conflictData.conflicts) ? conflictData.conflicts : [];
      conflictInfo.value = {
        message: conflictData.error || error.message || '备份中存在站点编号冲突',
        items,
        count: Number(conflictData.conflictCount) || items.length,
      };
      conflictModalOpen.value = true;
    } else {
      conflictModalOpen.value = false;
      errorMessage.value = error?.message || '恢复失败';
    }
  } finally {
    restoring.value = false;
  }
};
</script>

<style lang="scss" scoped>
.backup-card + .backup-card {
  margin-top: 18px;
}

.backup-conflict-list {
  max-height: 180px;
  margin: 10px 0 0;
  padding: 10px 14px 10px 32px;
  overflow-y: auto;
  color: #991b1b;
  line-height: 1.6;
  background: #fff8f8;
  border: 1px solid #f3c6c6;
  border-radius: 10px;
}

.backup-conflict-list li + li {
  margin-top: 4px;
}

.backup-tip-list {
  margin: 6px 0 0;
  padding-left: 20px;
  line-height: 1.65;
}
</style>
