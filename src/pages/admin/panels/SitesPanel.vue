<template>
  <div class="sites-panel">
    <div class="adm-alert adm-alert--info">
      <AdminIcon name="pin" />
      <span>
        全局站点用于跨线路识别同一物理车站（换乘站）。在「车站与音频」保存报站时会按中文站名自动匹配或创建站点；同站名自动归并，写法不同的站名可在这里「合并」或在音频表格里手动改绑。
      </span>
    </div>

    <div class="adm-toolbar">
      <div class="adm-filters">
        <input
          v-model="keyword"
          class="adm-input"
          style="min-width: 220px"
          placeholder="搜索中文或英文站名…"
          aria-label="搜索站点"
        />
        <select v-model="selectedLineId" class="adm-select" aria-label="按途经线路筛选">
          <option value="">全部途经线路</option>
          <option v-for="line in catalog.lines" :key="line.id" :value="line.id">
            {{ line.nameZh }}
          </option>
        </select>
      </div>
      <div class="adm-toolbar__group">
        <button
          type="button"
          class="adm-btn adm-btn--sm"
          :disabled="loading || syncing"
          @click="loadSites"
        >
          <AdminIcon name="refresh" />
          刷新
        </button>
        <button
          type="button"
          class="adm-btn adm-btn--sm"
          :disabled="loading || syncing"
          title="把当前未关联站点的报站条目按站名自动匹配/创建站点"
          @click="syncUnlinked"
        >
          <AdminIcon name="copy" />
          {{ syncing ? '补建中…' : '补建未关联条目' }}
        </button>
        <button type="button" class="adm-btn adm-btn--primary" @click="openCreate">
          <AdminIcon name="plus" />
          新增站点
        </button>
      </div>
    </div>

    <div v-if="panelError" class="adm-alert adm-alert--error">{{ panelError }}</div>

    <div class="adm-table-wrap sites-table-wrap">
      <table class="adm-table">
        <thead>
          <tr>
            <th style="min-width: 130px">中文标准站名</th>
            <th style="min-width: 150px">英文站名</th>
            <th style="min-width: 200px">途经线路</th>
            <th style="width: 110px">报站条目</th>
            <th style="text-align: right; min-width: 270px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading">
            <td colspan="5" style="text-align: center; color: #64748b; padding: 32px">
              正在加载全局站点…
            </td>
          </tr>
          <tr v-else-if="!filteredSites.length">
            <td colspan="5" style="text-align: center; color: #64748b; padding: 32px">
              暂无匹配的站点。可点击「新增站点」手动添加，或到「车站与音频」保存报站后自动生成。
            </td>
          </tr>
          <template v-else>
            <tr v-for="site in filteredSites" :key="site.id">
              <td data-label="中文标准站名">
                <strong>{{ site.nameZh }}</strong>
              </td>
              <td data-label="英文站名" class="adm-muted">{{ site.nameEn || '—' }}</td>
              <td data-label="途经线路">
                <div v-if="site.lines && site.lines.length" class="line-pills">
                  <span
                    v-for="line in site.lines"
                    :key="line.id"
                    class="line-pill"
                    :style="{ borderLeftColor: line.color }"
                  >
                    {{ line.nameZh }}
                  </span>
                </div>
                <span v-else class="adm-muted">—</span>
              </td>
              <td data-label="报站条目">
                <span class="adm-badge adm-badge--blue">{{ site.itemCount || 0 }} 条</span>
              </td>
              <td data-label="操作" style="text-align: right">
                <div class="adm-actions" style="justify-content: flex-end">
                  <button type="button" class="adm-btn adm-btn--sm" @click="openRelations(site)">
                    关联音频
                  </button>
                  <button type="button" class="adm-btn adm-btn--sm" @click="openEdit(site)">
                    编辑
                  </button>
                  <button
                    type="button"
                    class="adm-btn adm-btn--sm"
                    :disabled="sites.length < 2"
                    @click="openMerge(site)"
                  >
                    合并
                  </button>
                  <button
                    type="button"
                    class="adm-btn adm-btn--sm adm-btn--danger"
                    @click="removeSite(site)"
                  >
                    删除
                  </button>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <!-- 新增 / 编辑站点弹窗 -->
    <div v-if="formModalOpen" class="adm-modal-mask" @click.self="formModalOpen = false">
      <div class="adm-modal" role="dialog" aria-modal="true">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">{{ editingId ? '编辑站点' : '新增站点' }}</h2>
          <button
            type="button"
            class="adm-icon-btn"
            aria-label="关闭"
            @click="formModalOpen = false"
          >
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div v-if="formError" class="adm-alert adm-alert--error">{{ formError }}</div>
          <div class="adm-form-grid">
            <label class="adm-field">
              <span class="adm-field__label">中文标准站名 *</span>
              <input
                v-model="form.nameZh"
                class="adm-input"
                maxlength="120"
                placeholder="如：嘉禾望岗"
              />
            </label>
            <label class="adm-field">
              <span class="adm-field__label">英文站名（选填）</span>
              <input
                v-model="form.nameEn"
                class="adm-input"
                maxlength="200"
                placeholder="如：Jiahewanggang"
              />
            </label>
          </div>
          <p class="adm-field__hint" style="margin-top: 14px">
            同名判定会忽略首尾与内部空白；修改站点名称不会覆盖各方向已保存的报站显示名。
          </p>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" @click="formModalOpen = false">取消</button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="saving || !form.nameZh.trim()"
            @click="saveSiteForm"
          >
            {{ saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 关联音频弹窗 -->
    <div v-if="relationSiteId" class="adm-modal-mask" @click.self="closeRelations">
      <div class="adm-modal sites-modal--wide" role="dialog" aria-modal="true">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">
            关联报站音频{{ activeRelationSite ? `：${activeRelationSite.nameZh}` : '' }}
          </h2>
          <button type="button" class="adm-icon-btn" aria-label="关闭" @click="closeRelations">
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <p class="adm-muted" style="margin-top: 0">
            修改下方下拉框会立即把该条报站改绑到其他站点或解除关联（不影响音频内容）。如需把其他条目绑到本站，可在「车站与音频」的「关联站点」列选择本站。
          </p>
          <div v-if="relationsError" class="adm-alert adm-alert--error">{{ relationsError }}</div>
          <div class="adm-table-wrap">
            <table class="adm-table">
              <thead>
                <tr>
                  <th>线路</th>
                  <th>方向</th>
                  <th>报站显示名</th>
                  <th style="min-width: 180px">绑定到站点</th>
                  <th style="width: 100px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="loadingRelations">
                  <td colspan="5" style="text-align: center; color: #64748b; padding: 24px">
                    正在加载关联记录…
                  </td>
                </tr>
                <tr v-else-if="!relationItems.length">
                  <td colspan="5" style="text-align: center; color: #64748b; padding: 24px">
                    当前站点下已没有关联的报站条目。
                  </td>
                </tr>
                <template v-else>
                  <tr v-for="row in relationItems" :key="row.id">
                    <td data-label="线路">{{ row.lineName }}</td>
                    <td data-label="方向">
                      {{ row.directionTitle }}
                      <span v-if="row.directionSection" class="adm-muted">
                        （{{ row.directionSection }}）
                      </span>
                    </td>
                    <td data-label="报站显示名">
                      <div>{{ row.title }}</div>
                      <div v-if="row.subtitle" class="adm-muted">{{ row.subtitle }}</div>
                    </td>
                    <td data-label="绑定到站点">
                      <select
                        class="adm-select"
                        :value="row.siteId || '__none__'"
                        :disabled="busyItemId === row.id"
                        aria-label="改绑关联站点"
                        @change="changeItemSite(row, $event.target.value)"
                      >
                        <option value="__none__">不关联（解绑）</option>
                        <option v-for="opt in sites" :key="opt.id" :value="opt.id">
                          {{ opt.nameZh }}{{ opt.id === relationSiteId ? '（当前）' : '' }}
                        </option>
                      </select>
                    </td>
                    <td data-label="操作">
                      <button
                        type="button"
                        class="adm-btn adm-btn--sm"
                        @click="goDirection(row.directionId)"
                      >
                        音频页
                      </button>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" @click="closeRelations">关闭</button>
        </div>
      </div>
    </div>

    <!-- 合并站点弹窗 -->
    <div v-if="mergeSource" class="adm-modal-mask" @click.self="mergeSource = null">
      <div class="adm-modal" role="dialog" aria-modal="true">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">合并站点</h2>
          <button type="button" class="adm-icon-btn" aria-label="关闭" @click="mergeSource = null">
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div v-if="mergeError" class="adm-alert adm-alert--error">{{ mergeError }}</div>
          <div class="adm-alert adm-alert--warn">
            将把「{{ mergeSource.nameZh }}」关联的
            {{ mergeSource.itemCount || 0 }} 条报站全部转移到目标站点，然后删除源站点「{{
              mergeSource.nameZh
            }}」。音频与方向数据不会删除。
          </div>
          <label class="adm-field">
            <span class="adm-field__label">目标保留站点 *</span>
            <select v-model="mergeTargetId" class="adm-select">
              <option value="" disabled>请选择目标站点</option>
              <option
                v-for="opt in sites.filter((item) => item.id !== mergeSource.id)"
                :key="opt.id"
                :value="opt.id"
              >
                {{ opt.nameZh }}{{ opt.nameEn ? `（${opt.nameEn}）` : '' }}
              </option>
            </select>
          </label>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" @click="mergeSource = null">取消</button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="merging || !mergeTargetId"
            @click="confirmMerge"
          >
            {{ merging ? '合并中…' : '确认合并' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import AdminIcon from '../AdminIcon.vue';
import { adminApi } from '@/api/admin-api';

defineProps({
  catalog: { type: Object, default: () => ({ lines: [], directions: [] }) },
});

const emit = defineEmits(['notify', 'refresh', 'manage-direction']);

const sites = ref([]);
const loading = ref(false);
const syncing = ref(false);
const panelError = ref('');
const keyword = ref('');
const selectedLineId = ref('');

const filteredSites = computed(() => {
  const key = keyword.value.trim().toLowerCase();
  return sites.value.filter((site) => {
    if (
      key &&
      !site.nameZh.toLowerCase().includes(key) &&
      !(site.nameEn || '').toLowerCase().includes(key)
    ) {
      return false;
    }
    if (
      selectedLineId.value &&
      !(site.lines || []).some((line) => line.id === selectedLineId.value)
    ) {
      return false;
    }
    return true;
  });
});

const loadSites = async () => {
  loading.value = true;
  panelError.value = '';
  try {
    const data = await adminApi.getSites();
    sites.value = data.items || [];
  } catch (error) {
    panelError.value = error?.message || '加载站点失败';
  } finally {
    loading.value = false;
  }
};

const syncUnlinked = async () => {
  syncing.value = true;
  panelError.value = '';
  try {
    const data = await adminApi.syncSites();
    emit('notify', `已补建并关联 ${data.linked || 0} 条未关联报站记录`);
    await loadSites();
    emit('refresh');
  } catch (error) {
    panelError.value = error?.message || '补建失败';
  } finally {
    syncing.value = false;
  }
};

const formModalOpen = ref(false);
const editingId = ref('');
const form = ref({ nameZh: '', nameEn: '' });
const formError = ref('');
const saving = ref(false);

const openCreate = () => {
  editingId.value = '';
  form.value = { nameZh: '', nameEn: '' };
  formError.value = '';
  formModalOpen.value = true;
};

const openEdit = (site) => {
  editingId.value = site.id;
  form.value = { nameZh: site.nameZh, nameEn: site.nameEn || '' };
  formError.value = '';
  formModalOpen.value = true;
};

const saveSiteForm = async () => {
  if (!form.value.nameZh.trim()) {
    formError.value = '请填写中文标准站名';
    return;
  }
  saving.value = true;
  formError.value = '';
  const payload = { nameZh: form.value.nameZh.trim(), nameEn: form.value.nameEn.trim() };
  try {
    if (editingId.value) {
      await adminApi.updateSite(editingId.value, payload);
      emit('notify', '站点已更新（各方向报站显示名保持不变）');
    } else {
      await adminApi.createSite(payload);
      emit('notify', '已新增站点，可在「车站与音频」中手动选择绑定');
    }
    formModalOpen.value = false;
    await loadSites();
    emit('refresh');
  } catch (error) {
    formError.value = error?.message || '保存失败';
  } finally {
    saving.value = false;
  }
};

const removeSite = async (site) => {
  if (
    !window.confirm(
      `确定删除全局站点「${site.nameZh}」吗？\n只会解除 ${site.itemCount || 0} 条报站的站点关联，不会删除任何音频或方向数据。`,
    )
  ) {
    return;
  }
  try {
    await adminApi.deleteSite(site.id);
    emit('notify', `已删除站点「${site.nameZh}」，相关报站仅解除关联`);
    await loadSites();
    emit('refresh');
  } catch (error) {
    panelError.value = error?.message || '删除失败';
  }
};

const relationSiteId = ref('');
const relationItems = ref([]);
const loadingRelations = ref(false);
const relationsError = ref('');
const busyItemId = ref('');

const activeRelationSite = computed(
  () => sites.value.find((item) => item.id === relationSiteId.value) || null,
);

const loadRelations = async () => {
  if (!relationSiteId.value) return;
  loadingRelations.value = true;
  relationsError.value = '';
  try {
    const data = await adminApi.getSite(relationSiteId.value);
    relationItems.value = data.items || [];
  } catch (error) {
    relationsError.value = error?.message || '加载关联音频失败';
  } finally {
    loadingRelations.value = false;
  }
};

const openRelations = (site) => {
  relationSiteId.value = site.id;
  relationItems.value = [];
  loadRelations();
};

const closeRelations = () => {
  relationSiteId.value = '';
  relationItems.value = [];
};

const changeItemSite = async (row, value) => {
  const nextSiteId = value === '__none__' ? null : value;
  busyItemId.value = row.id;
  relationsError.value = '';
  try {
    await adminApi.updateStationItemSite(row.id, nextSiteId);
    emit(
      'notify',
      nextSiteId ? `已把「${row.title}」改绑到目标站点` : `已解除「${row.title}」的站点关联`,
    );
    await Promise.all([loadRelations(), loadSites()]);
    emit('refresh');
  } catch (error) {
    relationsError.value = error?.message || '改绑失败';
    await loadRelations();
  } finally {
    busyItemId.value = '';
  }
};

const goDirection = (directionId) => {
  closeRelations();
  emit('manage-direction', directionId);
};

const mergeSource = ref(null);
const mergeTargetId = ref('');
const merging = ref(false);
const mergeError = ref('');

const openMerge = (site) => {
  mergeSource.value = site;
  mergeTargetId.value = '';
  mergeError.value = '';
};

const confirmMerge = async () => {
  if (!mergeSource.value || !mergeTargetId.value) return;
  merging.value = true;
  mergeError.value = '';
  try {
    const data = await adminApi.mergeSite(mergeSource.value.id, mergeTargetId.value);
    emit('notify', `合并完成，已转移 ${data.moved || 0} 条报站关联`);
    mergeSource.value = null;
    await loadSites();
    emit('refresh');
  } catch (error) {
    mergeError.value = error?.message || '合并失败';
  } finally {
    merging.value = false;
  }
};

onMounted(loadSites);
</script>

<style lang="scss" scoped>
.sites-modal--wide {
  max-width: 980px;
}

.sites-table-wrap {
  max-height: 68vh;
  overflow: auto;

  th {
    position: sticky;
    top: 0;
    z-index: 1;
  }
}

.line-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.line-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid #e2e8f0;
  border-left-width: 4px;
  border-radius: 6px;
  background: #f8fafc;
  color: #1e293b;
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}

@media (max-width: 900px) {
  .sites-modal--wide {
    max-width: none;
  }

  /* 手机上卡片式展示，取消表格内部滚动与吸顶表头 */
  .sites-table-wrap {
    max-height: none;
    overflow: visible;

    th {
      position: static;
    }
  }
}
</style>
