<template>
  <div class="directions-panel">
    <div class="adm-toolbar">
      <div class="adm-filters">
        <label class="adm-muted" for="dir-line-select">所属线路</label>
        <select
          id="dir-line-select"
          v-model="selectedLineId"
          class="adm-select"
          style="min-width: 220px"
        >
          <option value="" disabled>请选择线路</option>
          <option v-for="line in catalog.lines" :key="line.id" :value="line.id">
            {{ line.nameZh }}（{{ line.category === 'intercity' ? '城际' : '地铁' }}）
          </option>
        </select>
      </div>
      <button
        type="button"
        class="adm-btn adm-btn--primary"
        :disabled="!selectedLineId"
        @click="openCreate"
      >
        <AdminIcon name="plus" />
        新增方向
      </button>
    </div>

    <div v-if="selectedLine" class="adm-alert adm-alert--info">
      <span>
        当前线路：<strong>{{ selectedLine.nameZh }}</strong>
        <template v-if="selectedLine.path">（前台地址 {{ selectedLine.path }}）</template>
        <template v-else>（状态为整理中或尚未配置路径，设置路径并上线后前台即可点击进入）</template>
      </span>
    </div>

    <div class="adm-table-wrap">
      <table class="adm-table">
        <thead>
          <tr>
            <th style="width: 90px">排序</th>
            <th>方向标题</th>
            <th>分组</th>
            <th>音频样式</th>
            <th>车站条目</th>
            <th>启用</th>
            <th style="text-align: right">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(dir, index) in lineDirections" :key="dir.id">
            <td data-label="排序">
              <div class="adm-actions">
                <button
                  type="button"
                  class="adm-icon-btn"
                  title="上移"
                  :disabled="index === 0 || busyId === dir.id"
                  @click="moveDirection(index, -1)"
                >
                  <AdminIcon name="arrow-up" />
                </button>
                <button
                  type="button"
                  class="adm-icon-btn"
                  title="下移"
                  :disabled="index === lineDirections.length - 1 || busyId === dir.id"
                  @click="moveDirection(index, 1)"
                >
                  <AdminIcon name="arrow-down" />
                </button>
              </div>
            </td>
            <td data-label="方向标题">
              <strong>{{ dir.titleCn }}</strong>
              <div class="adm-muted">{{ dir.titleEn || '—' }}</div>
              <div v-if="dir.customPath" class="adm-muted">别名：{{ dir.customPath }}</div>
            </td>
            <td data-label="分组">{{ dir.section || '默认' }}</td>
            <td data-label="音频样式">
              <span
                class="adm-badge"
                :class="dir.styleType === 'intercity' ? 'adm-badge--blue' : ''"
              >
                {{ dir.styleType === 'intercity' ? '报站 / 到站双音频' : '单音频播放' }}
              </span>
            </td>
            <td data-label="车站条目">{{ dir.stationCount || 0 }}</td>
            <td data-label="启用">
              <label class="adm-switch">
                <input
                  type="checkbox"
                  :checked="dir.enabled"
                  :disabled="busyId === dir.id"
                  @change="toggleEnabled(dir)"
                />
                {{ dir.enabled ? '是' : '否' }}
              </label>
            </td>
            <td data-label="操作" style="text-align: right">
              <div class="adm-actions" style="justify-content: flex-end">
                <button
                  type="button"
                  class="adm-btn adm-btn--sm"
                  @click="$emit('manage-stations', dir.id)"
                >
                  管理车站
                </button>
                <router-link :to="previewLocation(dir)" target="_blank" class="adm-btn adm-btn--sm">
                  <AdminIcon name="external" />
                  预览
                </router-link>
                <button type="button" class="adm-btn adm-btn--sm" @click="openEdit(dir)">
                  编辑
                </button>
                <button
                  type="button"
                  class="adm-btn adm-btn--sm adm-btn--danger"
                  :disabled="busyId === dir.id"
                  @click="removeDirection(dir)"
                >
                  删除
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="!lineDirections.length">
            <td colspan="7" style="text-align: center; color: #64748b; padding: 28px">
              该线路还没有方向卡片，点击「新增方向」添加，例如「西塱——广州东站」。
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
          <h2 class="adm-modal__title">{{ editingId ? '编辑方向' : '新增方向' }}</h2>
          <button type="button" class="adm-icon-btn" aria-label="关闭" @click="closeModal">
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div v-if="formError" class="adm-alert adm-alert--error">{{ formError }}</div>
          <div class="adm-form-grid">
            <label class="adm-field span-2">
              <span class="adm-field__label">中文标题 *</span>
              <input v-model="form.titleCn" class="adm-input" placeholder="例如：机场北——海傍" />
            </label>
            <label class="adm-field span-2">
              <span class="adm-field__label">英文标题</span>
              <input
                v-model="form.titleEn"
                class="adm-input"
                placeholder="例如：Airport N. towards Haibang"
              />
            </label>
            <label class="adm-field">
              <span class="adm-field__label">分组标题 section（选填）</span>
              <input
                v-model="form.section"
                class="adm-input"
                list="section-suggestions"
                placeholder="如：站站停、快车、B4列车报站"
              />
              <datalist id="section-suggestions">
                <option v-for="item in sectionSuggestions" :key="item" :value="item" />
              </datalist>
            </label>
            <label class="adm-field">
              <span class="adm-field__label">音频样式</span>
              <select v-model="form.styleType" class="adm-select">
                <option value="metro">地铁单音频（「播放」按钮）</option>
                <option value="intercity">城际双音频（「报站 / 到站」按钮）</option>
              </select>
            </label>
            <label class="adm-field">
              <span class="adm-field__label">排序值 sortOrder</span>
              <input v-model.number="form.sortOrder" type="number" class="adm-input" />
            </label>
            <label class="adm-field">
              <span class="adm-field__label">自定义页面别名 customPath（选填）</span>
              <input v-model="form.customPath" class="adm-input" placeholder="/metro/custom-path" />
              <span class="adm-field__hint">填写后访问此地址会自动跳转到该方向的车站页</span>
            </label>
            <label class="adm-check-row span-2">
              <input v-model="form.enabled" type="checkbox" />
              <span>在前台显示此方向卡片</span>
            </label>
          </div>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" :disabled="saving" @click="closeModal">取消</button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="saving"
            @click="saveDirection"
          >
            {{ saving ? '保存中…' : '保存方向' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import AdminIcon from '../AdminIcon.vue';
import { adminApi } from '@/api/admin-api';

const props = defineProps({
  catalog: { type: Object, default: () => ({ lines: [], directions: [] }) },
  loading: { type: Boolean, default: false },
});

const emit = defineEmits(['refresh', 'notify', 'manage-stations']);

const selectedLineId = ref('');
const busyId = ref('');
const panelError = ref('');

const modalOpen = ref(false);
const editingId = ref('');
const saving = ref(false);
const formError = ref('');
const form = ref({});

watch(
  () => props.catalog.lines,
  (lines) => {
    if (!lines.length) {
      selectedLineId.value = '';
      return;
    }
    if (!lines.some((line) => line.id === selectedLineId.value)) {
      selectedLineId.value = lines[0].id;
    }
  },
  { immediate: true },
);

const selectedLine = computed(() =>
  props.catalog.lines.find((line) => line.id === selectedLineId.value),
);

const lineDirections = computed(() =>
  props.catalog.directions
    .filter((dir) => dir.lineId === selectedLineId.value)
    .slice()
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
);

const sectionSuggestions = computed(() => {
  const values = new Set(['站站停', '快车', 'B4列车报站']);
  lineDirections.value.forEach((dir) => {
    if (dir.section) values.add(dir.section);
  });
  return Array.from(values);
});

const directionToPayload = (dir) => ({
  lineId: dir.lineId || selectedLineId.value,
  titleCn: dir.titleCn,
  titleEn: dir.titleEn || '',
  section: dir.section || '',
  styleType: dir.styleType || 'metro',
  customPath: dir.customPath || '',
  sortOrder: dir.sortOrder ?? 0,
  enabled: dir.enabled !== false,
});

const previewLocation = (dir) => ({
  path: dir.styleType === 'intercity' ? '/stations/intercity' : '/stations/metro',
  query: { direction: dir.id },
});

const moveDirection = async (index, delta) => {
  const current = lineDirections.value[index];
  const neighbor = lineDirections.value[index + delta];
  if (!current || !neighbor) return;
  busyId.value = current.id;
  panelError.value = '';
  try {
    await Promise.all([
      adminApi.updateDirection(current.id, {
        ...directionToPayload(current),
        sortOrder: neighbor.sortOrder ?? index + delta,
      }),
      adminApi.updateDirection(neighbor.id, {
        ...directionToPayload(neighbor),
        sortOrder: current.sortOrder ?? index,
      }),
    ]);
    await emit('refresh');
  } catch (error) {
    panelError.value = error?.message || '调整顺序失败';
  } finally {
    busyId.value = '';
  }
};

const toggleEnabled = async (dir) => {
  busyId.value = dir.id;
  panelError.value = '';
  try {
    await adminApi.updateDirection(dir.id, {
      ...directionToPayload(dir),
      enabled: !dir.enabled,
    });
    await emit('refresh');
  } catch (error) {
    panelError.value = error?.message || '更新失败';
  } finally {
    busyId.value = '';
  }
};

const removeDirection = async (dir) => {
  if (typeof window === 'undefined') return;
  if (
    !window.confirm(
      `确定删除方向「${dir.titleCn}」吗？其下 ${dir.stationCount || 0} 条车站记录也会一并删除。`,
    )
  ) {
    return;
  }
  busyId.value = dir.id;
  panelError.value = '';
  try {
    await adminApi.deleteDirection(dir.id);
    emit('notify', `已删除方向「${dir.titleCn}」`);
    await emit('refresh');
  } catch (error) {
    panelError.value = error?.message || '删除失败';
  } finally {
    busyId.value = '';
  }
};

const openCreate = () => {
  editingId.value = '';
  formError.value = '';
  const isIntercityLine = selectedLine.value?.category === 'intercity';
  form.value = {
    lineId: selectedLineId.value,
    titleCn: '',
    titleEn: '',
    section: '',
    styleType: isIntercityLine ? 'intercity' : 'metro',
    customPath: '',
    sortOrder: lineDirections.value.length,
    enabled: true,
  };
  modalOpen.value = true;
};

const openEdit = (dir) => {
  editingId.value = dir.id;
  formError.value = '';
  form.value = directionToPayload(dir);
  modalOpen.value = true;
};

const closeModal = () => {
  if (!saving.value) modalOpen.value = false;
};

const saveDirection = async () => {
  formError.value = '';
  if (!form.value.titleCn || !form.value.titleCn.trim()) {
    formError.value = '请填写方向中文标题';
    return;
  }
  if (
    form.value.customPath &&
    !/^\/(metro|intercity)\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)?$/.test(form.value.customPath.trim())
  ) {
    formError.value = '自定义路径需形如 /metro/xxx 或 /intercity/xxx';
    return;
  }
  saving.value = true;
  try {
    const payload = {
      ...directionToPayload(form.value),
      titleCn: form.value.titleCn.trim(),
      customPath: (form.value.customPath || '').trim(),
      sortOrder: Number(form.value.sortOrder) || 0,
    };
    if (editingId.value) {
      await adminApi.updateDirection(editingId.value, payload);
      emit('notify', '已更新方向');
    } else {
      await adminApi.createDirection(payload);
      emit('notify', '已新增方向');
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
