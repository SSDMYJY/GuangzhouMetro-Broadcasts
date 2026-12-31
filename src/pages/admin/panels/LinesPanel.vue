<template>
  <div class="lines-panel">
    <div class="adm-toolbar">
      <div class="adm-filters">
        <input v-model="keyword" class="adm-input" placeholder="搜索线路名称、编号或徽标…" />
        <select v-model="categoryFilter" class="adm-select" aria-label="按类型筛选">
          <option value="all">全部类型</option>
          <option value="metro">地铁</option>
          <option value="intercity">城际</option>
        </select>
        <select v-model="statusFilter" class="adm-select" aria-label="按状态筛选">
          <option value="all">全部状态</option>
          <option value="live">已上线</option>
          <option value="upcoming">整理中</option>
        </select>
      </div>
      <button type="button" class="adm-btn adm-btn--primary" @click="openCreate">
        <AdminIcon name="plus" />
        新增线路
      </button>
    </div>

    <div class="adm-table-wrap">
      <table class="adm-table lines-table">
        <thead>
          <tr>
            <th style="width: 84px">排序</th>
            <th style="width: 290px">线路</th>
            <th style="width: 118px">类型 / 状态</th>
            <th style="width: 165px">前台路径</th>
            <th style="width: 68px">方向数</th>
            <th style="width: 76px">启用</th>
            <th style="width: 220px; text-align: right">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, index) in filteredLines" :key="line.id">
            <td data-label="排序">
              <div class="sort-actions">
                <button
                  type="button"
                  class="adm-icon-btn"
                  title="上移"
                  :disabled="isFirstVisible(line) || busyId === line.id"
                  @click="moveLine(line, -1)"
                >
                  <AdminIcon name="arrow-up" />
                </button>
                <button
                  type="button"
                  class="adm-icon-btn"
                  title="下移"
                  :disabled="isLastVisible(line) || busyId === line.id"
                  @click="moveLine(line, 1)"
                >
                  <AdminIcon name="arrow-down" />
                </button>
              </div>
            </td>
            <td data-label="线路">
              <div class="line-cell">
                <div
                  class="line-card-preview"
                  :class="{ 'line-card-preview--intercity': line.category === 'intercity' }"
                  @click.prevent
                >
                  <HomeLineCard :line="line" />
                </div>
                <div>
                  <strong>{{ line.nameZh }}</strong>
                  <div class="adm-muted">{{ line.nameEn || '—' }} · ID: {{ line.id }}</div>
                </div>
              </div>
            </td>
            <td data-label="类型 / 状态">
              <span class="adm-badge">{{ line.category === 'intercity' ? '城际' : '地铁' }}</span>
              <span
                class="adm-badge"
                :class="line.status === 'live' ? 'adm-badge--green' : 'adm-badge--amber'"
                style="margin-left: 4px"
              >
                {{ line.status === 'live' ? '已上线' : '整理中' }}
              </span>
            </td>
            <td data-label="前台路径">
              <code v-if="line.path">{{ line.path }}</code>
              <span v-else class="adm-muted">无（置灰卡片）</span>
            </td>
            <td data-label="方向数">{{ line.directionCount || 0 }}</td>
            <td data-label="启用">
              <label class="adm-switch">
                <input
                  type="checkbox"
                  :checked="line.enabled"
                  :disabled="busyId === line.id"
                  @change="toggleEnabled(line)"
                />
                {{ line.enabled ? '是' : '否' }}
              </label>
            </td>
            <td data-label="操作" style="text-align: right">
              <div class="adm-actions" style="justify-content: flex-end">
                <router-link
                  v-if="line.to"
                  :to="line.to"
                  target="_blank"
                  class="adm-btn adm-btn--sm"
                  title="在新窗口预览前台线路页"
                >
                  <AdminIcon name="external" />
                  预览
                </router-link>
                <button type="button" class="adm-btn adm-btn--sm" @click="openEdit(line)">
                  <AdminIcon name="edit" />
                  编辑
                </button>
                <button
                  type="button"
                  class="adm-btn adm-btn--sm adm-btn--danger"
                  :disabled="busyId === line.id"
                  @click="removeLine(line)"
                >
                  删除
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="!filteredLines.length">
            <td colspan="7" style="text-align: center; color: #64748b; padding: 28px">
              {{ loading ? '正在加载线路…' : '没有匹配的线路，点击右上角「新增线路」创建' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="panelError" class="adm-alert adm-alert--error" style="margin-top: 14px">
      {{ panelError }}
    </div>

    <div v-if="modalOpen" class="adm-modal-mask" @click.self="closeModal">
      <div class="adm-modal" role="dialog" aria-modal="true">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">{{ editingId ? '编辑线路' : '新增线路' }}</h2>
          <button type="button" class="adm-icon-btn" aria-label="关闭" @click="closeModal">
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div v-if="formError" class="adm-alert adm-alert--error">{{ formError }}</div>
          <div class="adm-form-grid">
            <label class="adm-field">
              <span class="adm-field__label">线路类型</span>
              <select v-model="form.category" class="adm-select" @change="onCategoryChange">
                <option value="metro">地铁</option>
                <option value="intercity">城际</option>
              </select>
            </label>
            <label class="adm-field">
              <span class="adm-field__label">上线状态</span>
              <select v-model="form.status" class="adm-select" @change="onStatusChange">
                <option value="live">已上线（前台可点击）</option>
                <option value="upcoming">整理中（前台灰色置灰）</option>
              </select>
            </label>
            <label class="adm-field">
              <span class="adm-field__label">中文名称 *</span>
              <input
                v-model="form.nameZh"
                class="adm-input"
                placeholder="例如：4号线 或 广清城际"
              />
            </label>
            <label class="adm-field">
              <span class="adm-field__label">英文名称</span>
              <input v-model="form.nameEn" class="adm-input" placeholder="例如：Line 4" />
            </label>
            <label class="adm-field">
              <span class="adm-field__label">编号 num</span>
              <input v-model="form.num" class="adm-input" placeholder="例如：4、APM" />
            </label>
            <label class="adm-field">
              <span class="adm-field__label">徽标 emblem（字母/汉字角标）</span>
              <input
                v-model="form.emblem"
                class="adm-input"
                placeholder="地铁留空用编号；城际如「广清」"
              />
            </label>
            <label class="adm-field">
              <span class="adm-field__label">单位 unit</span>
              <input v-model="form.unit" class="adm-input" placeholder="号线 / 城际 / 线" />
            </label>
            <label class="adm-field">
              <span class="adm-field__label">英文简称 tileEn（选填）</span>
              <input v-model="form.tileEn" class="adm-input" placeholder="特殊徽标下方小字" />
            </label>
            <div class="adm-field">
              <span class="adm-field__label">主题色 color</span>
              <div class="adm-color-row">
                <input
                  class="adm-color-picker"
                  type="color"
                  :value="isHex(form.color) ? form.color : '#00629B'"
                  @input="form.color = $event.target.value"
                />
                <input v-model="form.color" class="adm-input" placeholder="#00629B" />
              </div>
            </div>
            <div class="adm-field">
              <span class="adm-field__label">文字颜色 textColor</span>
              <div class="adm-color-row">
                <input
                  class="adm-color-picker"
                  type="color"
                  :value="isHex(form.textColor) ? form.textColor : '#FFFFFF'"
                  @input="form.textColor = $event.target.value"
                />
                <input v-model="form.textColor" class="adm-input" placeholder="#FFFFFF" />
              </div>
            </div>
            <div class="adm-field span-2">
              <span class="adm-field__label">前台页面路径 path</span>
              <div class="adm-color-row">
                <input
                  v-model="form.path"
                  class="adm-input"
                  placeholder="例如 /metro/4 或 /intercity/guangqing"
                />
                <button
                  type="button"
                  class="adm-btn"
                  style="white-space: nowrap"
                  @click="fillSuggestedPath"
                >
                  自动填充
                </button>
              </div>
              <span class="adm-field__hint">
                格式为 /metro/xxx 或 /intercity/xxx；留空且状态为已上线时会按编号自动生成。
              </span>
            </div>
            <label class="adm-field">
              <span class="adm-field__label">排序值 sortOrder（越小越靠前）</span>
              <input v-model.number="form.sortOrder" type="number" class="adm-input" />
            </label>
            <div class="adm-field span-2">
              <span class="adm-field__label">卡片实时预览（与首页样式一致）</span>
              <div class="preview-stage" @click.prevent>
                <HomeLineCard :line="previewLine" />
              </div>
              <span class="adm-field__hint">
                直接渲染前台首页卡片组件；「整理中」状态按前台规则显示为灰色不可点击样式，城际卡片宽度更宽。
              </span>
            </div>
            <label class="adm-check-row span-2">
              <input v-model="form.enabled" type="checkbox" />
              <span>在前台公开显示该线路（取消勾选则隐藏，不删除数据）</span>
            </label>
          </div>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" :disabled="saving" @click="closeModal">取消</button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="saving"
            @click="saveLine"
          >
            {{ saving ? '保存中…' : '保存线路' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import AdminIcon from '../AdminIcon.vue';
import HomeLineCard from '@/pages/index/components/HomeLineCard.vue';
import { adminApi } from '@/api/admin-api';

const props = defineProps({
  catalog: { type: Object, default: () => ({ lines: [], directions: [] }) },
  loading: { type: Boolean, default: false },
});

const emit = defineEmits(['refresh', 'notify']);

const keyword = ref('');
const categoryFilter = ref('all');
const statusFilter = ref('all');
const busyId = ref('');
const panelError = ref('');

const modalOpen = ref(false);
const editingId = ref('');
const saving = ref(false);
const formError = ref('');
const form = ref({});

const isHex = (value) => /^#[0-9a-fA-F]{6}$/.test(value || '');

const orderedLines = computed(() =>
  [...props.catalog.lines].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
);

const previewLine = computed(() => {
  const data = form.value || {};
  return {
    id: 'preview',
    category: data.category || 'metro',
    num: data.num || '',
    unit: data.unit || '号线',
    tileEn: data.tileEn || '',
    nameZh: data.nameZh || data.num || '线路名称',
    nameEn: data.nameEn || (data.num ? `Line ${data.num}` : ''),
    color: data.color || '#00629B',
    textColor: data.textColor || '#FFFFFF',
    path: data.path || '',
    status: data.status || 'live',
    to: data.status === 'live' ? data.path || `/metro/${data.num || 'preview'}` : undefined,
  };
});

const filteredLines = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return orderedLines.value.filter((line) => {
    if (categoryFilter.value !== 'all' && line.category !== categoryFilter.value) return false;
    if (statusFilter.value !== 'all' && line.status !== statusFilter.value) return false;
    if (!kw) return true;
    return [line.nameZh, line.nameEn, line.num, line.emblem, line.id]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(kw);
  });
});

const visiblePosition = (line) => filteredLines.value.findIndex((item) => item.id === line.id);
const isFirstVisible = (line) => visiblePosition(line) <= 0;
const isLastVisible = (line) => {
  const pos = visiblePosition(line);
  return pos < 0 || pos >= filteredLines.value.length - 1;
};

const lineToPayload = (line) => ({
  category: line.category,
  num: line.num || '',
  emblem: line.emblem || '',
  unit: line.unit || '号线',
  tileEn: line.tileEn || '',
  nameZh: line.nameZh,
  nameEn: line.nameEn || '',
  color: line.color || '#00629B',
  textColor: line.textColor || '#FFFFFF',
  path: line.path || '',
  status: line.status || 'live',
  sortOrder: line.sortOrder || 0,
  enabled: line.enabled !== false,
});

const moveLine = async (line, delta) => {
  const visible = filteredLines.value;
  const target = visible[visiblePosition(line) + delta];
  if (!target) return;
  const master = orderedLines.value.map((item) => item.id);
  const idxA = master.indexOf(line.id);
  const idxB = master.indexOf(target.id);
  if (idxA < 0 || idxB < 0) return;
  [master[idxA], master[idxB]] = [master[idxB], master[idxA]];
  panelError.value = '';
  busyId.value = line.id;
  try {
    await adminApi.reorderLines(master);
    await emit('refresh');
  } catch (error) {
    panelError.value = error?.message || '调整排序失败';
  } finally {
    busyId.value = '';
  }
};

const toggleEnabled = async (line) => {
  panelError.value = '';
  busyId.value = line.id;
  try {
    await adminApi.updateLine(line.id, { ...lineToPayload(line), enabled: !line.enabled });
    emit('notify', `已${!line.enabled ? '显示' : '隐藏'}「${line.nameZh}」`);
    await emit('refresh');
  } catch (error) {
    panelError.value = error?.message || '更新失败';
  } finally {
    busyId.value = '';
  }
};

const removeLine = async (line) => {
  if (typeof window === 'undefined') return;
  const confirmed = window.confirm(
    `确定删除线路「${line.nameZh}」吗？\n其下的 ${line.directionCount || 0} 个方向及对应车站条目也会一并删除，此操作不可撤销（可先导出备份）。`,
  );
  if (!confirmed) return;
  panelError.value = '';
  busyId.value = line.id;
  try {
    await adminApi.deleteLine(line.id);
    emit('notify', `已删除线路「${line.nameZh}」`);
    await emit('refresh');
  } catch (error) {
    panelError.value = error?.message || '删除失败';
  } finally {
    busyId.value = '';
  }
};

const suggestedPath = (target) => {
  const slug = String(target.num || target.emblem || 'new-line')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const prefix = target.category === 'intercity' ? '/intercity/' : '/metro/';
  return `${prefix}${slug || 'new-line'}`;
};

const fillSuggestedPath = () => {
  form.value.path = suggestedPath(form.value);
};

const onCategoryChange = () => {
  form.value.unit = form.value.category === 'intercity' ? '城际' : '号线';
  if (!editingId.value) fillSuggestedPath();
};

const onStatusChange = () => {
  if (form.value.status === 'live' && !form.value.path) fillSuggestedPath();
};

const openCreate = () => {
  editingId.value = '';
  formError.value = '';
  const maxOrder = orderedLines.value.reduce((max, item) => Math.max(max, item.sortOrder || 0), 0);
  form.value = {
    category: 'metro',
    num: '',
    emblem: '',
    unit: '号线',
    tileEn: '',
    nameZh: '',
    nameEn: '',
    color: '#00629B',
    textColor: '#FFFFFF',
    path: '',
    status: 'live',
    sortOrder: maxOrder + 1,
    enabled: true,
  };
  modalOpen.value = true;
};

const openEdit = (line) => {
  editingId.value = line.id;
  formError.value = '';
  form.value = lineToPayload(line);
  modalOpen.value = true;
};

const closeModal = () => {
  if (!saving.value) modalOpen.value = false;
};

const saveLine = async () => {
  const data = form.value;
  formError.value = '';
  if (!data.nameZh || !data.nameZh.trim()) {
    formError.value = '请填写线路中文名称';
    return;
  }
  if (!isHex(data.color) || !isHex(data.textColor)) {
    formError.value = '颜色需为 #RRGGBB 格式（例如 #00629B）';
    return;
  }
  if (
    data.path &&
    !/^\/(metro|intercity)\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)?$/.test(data.path.trim())
  ) {
    formError.value = '页面路径需形如 /metro/4 或 /intercity/xxx';
    return;
  }

  saving.value = true;
  try {
    const payload = {
      ...lineToPayload({ ...data, sortOrder: Number(data.sortOrder) || 0 }),
      path: data.path.trim(),
    };
    if (editingId.value) {
      await adminApi.updateLine(editingId.value, payload);
      emit('notify', `已更新线路「${payload.nameZh}」`);
    } else {
      await adminApi.createLine(payload);
      emit('notify', `已创建线路「${payload.nameZh}」`);
    }
    modalOpen.value = false;
    await emit('refresh');
  } catch (error) {
    formError.value = error?.message || '保存失败';
  } finally {
    saving.value = false;
  }
};
</script>

<style lang="scss" scoped>
.sort-actions {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
}

.line-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.line-cell > div:last-child {
  min-width: 0;
}

.line-cell .adm-muted {
  overflow-wrap: anywhere;
}

.lines-table {
  table-layout: fixed;
}

/* 后台表格内复用 HomeLineCard，整体等比缩放 0.65 保持原始比例，避免撑宽「线路」列（首页尺寸不变） */
.line-card-preview {
  flex-shrink: 0;
  width: calc(147.5px * 0.65);
  height: calc(4.5834rem * 0.65);
  overflow: hidden;
  cursor: default;
}

.line-card-preview--intercity {
  width: calc(327.5px * 0.65);
}

.line-card-preview :deep(.line-tile) {
  transform-origin: top left;
  transform: scale(0.65);
  pointer-events: none;
}

.line-card-preview :deep(.line-tile:not(.line-tile--disabled):hover) {
  transform: scale(0.65);
  box-shadow: none;
}

.preview-stage {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  min-height: 96px;
  padding: 14px 16px;
  border: 1px dashed #cbd5e1;
  border-radius: 10px;
  background: #f8fafc;
  cursor: default;
}

@media (max-width: 900px) {
  /* 卡片式布局下不再需要列宽下限，标题允许换行，避免横向溢出 */
  .line-cell {
    min-width: 0;
    flex-wrap: wrap;
    gap: 10px;
  }

  /* 手机端列表卡片里不显示大号线路色块，名称与 ID 已足够辨认，节省纵向空间 */
  .line-card-preview {
    display: none;
  }

  .line-cell > div:last-child {
    flex: 1 1 140px;
    min-width: 0;
    word-break: break-word;
  }
}
</style>
