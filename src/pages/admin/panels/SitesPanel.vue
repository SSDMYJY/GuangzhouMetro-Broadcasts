<template>
  <div class="sites-panel">
    <div class="adm-alert adm-alert--info">
      <AdminIcon name="pin" />
      <span>
        全局站点统一维护各站的中英文标准站名与途经线路编号：关联该站点的所有方向与前台报站都会自动使用这里的中英文站名。车站编号点击右上角「编号管理」按线路统一设置；写法不同的重复站点可在这里「合并」或在「车站与音频」表格里改绑。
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
          :disabled="!catalog.lines.length"
          title="按线路统一管理全局站点编号，同线路所有方向共用"
          @click="openNumberManager(selectedLineId || undefined)"
        >
          <AdminIcon name="edit" />
          编号管理
        </button>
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
                    <span v-if="line.stationNo != null" class="line-pill-code">
                      {{ lineStationCode(line) }}
                    </span>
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
            同名判定会忽略首尾与内部空白；保存后会同步更新所有线路和方向中关联该站点的中英文站名，并立即对前台生效。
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

    <!-- 线路编号管理弹窗 -->
    <div v-if="numberModalOpen" class="adm-modal-mask" @click.self="closeNumberManager">
      <div class="adm-modal sites-modal--wide" role="dialog" aria-modal="true">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">线路编号管理（全线路方向共用）</h2>
          <button
            type="button"
            class="adm-icon-btn"
            aria-label="关闭编号管理"
            @click="closeNumberManager"
          >
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div v-if="numberError" class="adm-alert adm-alert--error">{{ numberError }}</div>
          <p class="adm-muted number-modal-hint">
            选择一条线路后，统一维护其全局站点的编号；同一条线路的正向、反向等所有方向自动共用这套编号。编号区间
            1–999 且同线路不可重复；「一键反向编号」只把数字倒转（如 1..16 变为
            16..1），不会移动车站排列顺序。修改后点击底部「保存编号更改」生效。
          </p>
          <div class="number-modal-toolbar">
            <select
              class="adm-select"
              :value="numberLineId"
              aria-label="选择要管理编号的线路"
              :disabled="loadingNumbers || savingNumbers"
              @change="changeNumberLine"
            >
              <option v-for="line in catalog.lines" :key="line.id" :value="line.id">
                {{ line.nameZh }}
              </option>
            </select>
            <div class="adm-actions">
              <button
                type="button"
                class="adm-btn adm-btn--sm"
                :disabled="loadingNumbers || savingNumbers || numberItems.length < 2"
                @click="resetLineNumbersSequential"
              >
                按当前顺序重排为 1..N
              </button>
              <button
                type="button"
                class="adm-btn adm-btn--sm"
                :disabled="loadingNumbers || savingNumbers || numberItems.length < 2"
                @click="reverseLineNumbers"
              >
                一键反向编号
              </button>
            </div>
          </div>

          <div class="adm-table-wrap number-table-wrap">
            <table class="adm-table">
              <thead>
                <tr>
                  <th style="min-width: 130px">站点（基准顺序）</th>
                  <th style="min-width: 150px">车站编号</th>
                  <th style="min-width: 120px">完整编号预览</th>
                  <th style="width: 110px">报站条目</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="loadingNumbers">
                  <td colspan="4" style="text-align: center; color: #64748b; padding: 28px">
                    正在加载线路站点编号…
                  </td>
                </tr>
                <tr v-else-if="!numberItems.length">
                  <td colspan="4" style="text-align: center; color: #64748b; padding: 28px">
                    当前线路还没有关联的全局站点。请先在「车站与音频」为该线路添加车站报站。
                  </td>
                </tr>
                <template v-else>
                  <tr v-for="item in numberItems" :key="item.siteId">
                    <td data-label="站点（基准顺序）">
                      <strong>{{ item.nameZh }}</strong>
                      <div v-if="item.nameEn" class="adm-muted">{{ item.nameEn }}</div>
                    </td>
                    <td data-label="车站编号">
                      <div class="line-no-editor">
                        <span
                          class="line-no-prefix"
                          :style="{ borderColor: numberLineColor, color: numberLineColor }"
                        >
                          {{ numberLinePrefix }}
                        </span>
                        <input
                          v-model="item.stationNo"
                          class="adm-input line-no-input"
                          type="text"
                          inputmode="numeric"
                          maxlength="3"
                          placeholder="01"
                          :aria-label="`${item.nameZh} 的线路编号`"
                          @input="numberDirty = true"
                        />
                      </div>
                    </td>
                    <td data-label="完整编号预览">
                      <span class="adm-badge adm-badge--blue">{{ previewNumberCode(item) }}</span>
                    </td>
                    <td data-label="报站条目" class="adm-muted">{{ item.itemCount }} 条</td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </div>
        <div class="adm-modal__footer">
          <span v-if="numberDirty" class="adm-badge adm-badge--amber number-dirty-badge">
            编号有未保存修改
          </span>
          <button type="button" class="adm-btn" @click="closeNumberManager">取消</button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="savingNumbers || loadingNumbers || !numberDirty || !numberItems.length"
            @click="saveLineNumbers"
          >
            {{ savingNumbers ? '保存中…' : '保存编号更改' }}
          </button>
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
import { computed, onMounted, ref, watch } from 'vue';
import AdminIcon from '../AdminIcon.vue';
import { adminApi } from '@/api/admin-api';

const props = defineProps({
  catalog: { type: Object, default: () => ({ lines: [], directions: [] }) },
  preferredNumberLineId: { type: String, default: '' },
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

onMounted(async () => {
  await loadSites();
  if (props.preferredNumberLineId) openNumberManager(props.preferredNumberLineId);
});

watch(
  () => props.preferredNumberLineId,
  (val) => {
    if (val) openNumberManager(val);
  },
);

const lineStationCode = (line) => {
  const catalogLine = props.catalog.lines.find((item) => item.id === line.id);
  const prefix = String(catalogLine?.codePrefix || line.num || catalogLine?.num || '').trim();
  return `${prefix || line.nameZh}-${String(line.stationNo).padStart(2, '0')}`;
};

// ---------- 线路编号管理（跨方向共享） ----------

const numberModalOpen = ref(false);
const numberLineId = ref('');
const numberItems = ref([]);
const loadingNumbers = ref(false);
const savingNumbers = ref(false);
const numberDirty = ref(false);
const numberError = ref('');

const activeNumberLine = computed(
  () => props.catalog.lines.find((item) => item.id === numberLineId.value) || null,
);
const numberLinePrefix = computed(() => {
  const line = activeNumberLine.value;
  if (!line) return '—';
  return (
    String(line.codePrefix || line.num || line.emblem || '').trim() ||
    line.nameZh?.match(/\d+/)?.[0] ||
    '—'
  );
});
const numberLineColor = computed(() => activeNumberLine.value?.color || '#00629B');

const toNumberDraft = (raw) => ({
  siteId: raw.siteId,
  nameZh: raw.nameZh || '',
  nameEn: raw.nameEn || '',
  stationNo: String(raw.stationNo ?? ''),
  itemCount: raw.itemCount || 0,
});

const loadLineNumbers = async () => {
  if (!numberLineId.value) {
    numberItems.value = [];
    numberDirty.value = false;
    return;
  }
  loadingNumbers.value = true;
  numberError.value = '';
  try {
    const data = await adminApi.getLineStationNumbers(numberLineId.value);
    numberItems.value = (data.items || []).map(toNumberDraft);
    numberDirty.value = false;
  } catch (error) {
    numberError.value = error?.message || '加载线路编号失败';
  } finally {
    loadingNumbers.value = false;
  }
};

const openNumberManager = (lineId) => {
  const nextLineId = lineId || selectedLineId.value || props.catalog.lines[0]?.id || '';
  numberLineId.value = nextLineId;
  numberItems.value = [];
  numberError.value = '';
  numberDirty.value = false;
  numberModalOpen.value = true;
  loadLineNumbers();
};

const closeNumberManager = () => {
  numberModalOpen.value = false;
  numberItems.value = [];
  numberError.value = '';
  numberDirty.value = false;
};

const changeNumberLine = (event) => {
  if (
    numberDirty.value &&
    !window.confirm('当前线路编号有未保存修改，确定切换线路并放弃这些修改吗？')
  ) {
    event.target.value = numberLineId.value;
    return;
  }
  numberLineId.value = event.target.value;
  loadLineNumbers();
};

const resetLineNumbersSequential = () => {
  numberItems.value = numberItems.value.map((item, index) => ({
    ...item,
    stationNo: String(index + 1),
  }));
  numberDirty.value = true;
  numberError.value = '';
};

const reverseLineNumbers = () => {
  const total = numberItems.value.length;
  numberItems.value = numberItems.value.map((item, index) => ({
    ...item,
    stationNo: String(total - index),
  }));
  numberDirty.value = true;
  numberError.value = '';
};

const previewNumberCode = (item) => {
  const text = String(item.stationNo ?? '').trim();
  if (!/^\d+$/.test(text)) return '编号无效';
  return `${numberLinePrefix.value}-${text.padStart(2, '0')}`;
};

const saveLineNumbers = async () => {
  const seen = new Set();
  for (const item of numberItems.value) {
    const text = String(item.stationNo ?? '').trim();
    const num = Number(text);
    if (!/^\d+$/.test(text) || !Number.isInteger(num) || num < 1 || num > 999) {
      numberError.value = `「${item.nameZh}」的编号需为 1–999 的整数`;
      return;
    }
    if (seen.has(num)) {
      numberError.value = `编号 ${num} 重复：同一线路内不同站点的编号不能重复`;
      return;
    }
    seen.add(num);
  }

  savingNumbers.value = true;
  numberError.value = '';
  try {
    const data = await adminApi.saveLineStationNumbers(
      numberLineId.value,
      numberItems.value.map((item) => ({
        siteId: item.siteId,
        stationNo: Number(String(item.stationNo).trim()),
      })),
    );
    numberItems.value = (data.items || []).map(toNumberDraft);
    numberDirty.value = false;
    emit('notify', `${data.line?.nameZh || '当前线路'}编号已保存，本线路所有方向已同步生效`);
    await loadSites();
    emit('refresh');
  } catch (error) {
    numberError.value = error?.message || '保存编号失败';
  } finally {
    savingNumbers.value = false;
  }
};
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
  gap: 6px;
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

.line-pill-code {
  color: #0f172a;
  font-weight: 700;
}

.number-modal-hint {
  margin-top: 0;
  font-size: 0.84rem;
  line-height: 1.6;
}

.number-modal-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.number-table-wrap {
  max-height: 50vh;
  overflow: auto;
}

.line-no-editor {
  display: flex;
  align-items: center;
  gap: 6px;
}

.line-no-prefix {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 38px;
  height: 34px;
  padding: 0 8px;
  border: 2px solid #00629b;
  border-radius: 999px;
  background: #fff;
  font-weight: 700;
}

.line-no-input {
  width: 86px;
  font-weight: 600;
}

.number-dirty-badge {
  margin-right: auto;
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
