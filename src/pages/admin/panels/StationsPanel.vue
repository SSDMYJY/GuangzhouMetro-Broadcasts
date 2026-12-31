<template>
  <div class="stations-panel">
    <div class="adm-card" style="margin-bottom: 16px">
      <div class="adm-toolbar" style="margin-bottom: 0">
        <div class="adm-filters">
          <select
            v-model="selectedLineId"
            class="adm-select"
            aria-label="选择线路"
            @change="onLineChange"
          >
            <option value="" disabled>选择线路</option>
            <option v-for="line in catalog.lines" :key="line.id" :value="line.id">
              {{ line.nameZh }}
            </option>
          </select>
          <select
            v-model="selectedDirectionId"
            class="adm-select"
            style="min-width: 230px"
            aria-label="选择方向"
          >
            <option value="" disabled>选择方向</option>
            <option v-for="dir in lineDirections" :key="dir.id" :value="dir.id">
              {{ dir.titleCn }}{{ dir.section ? `（${dir.section}）` : '' }} ·
              {{ dir.stationCount || 0 }} 站
            </option>
          </select>
        </div>

        <div v-if="selectedDirection" class="adm-toolbar__group">
          <span class="adm-badge adm-badge--blue">
            {{ selectedDirection.styleType === 'intercity' ? '报站/到站双音频' : '单音频播放' }}
          </span>
          <router-link :to="previewLocation" target="_blank" class="adm-btn adm-btn--sm">
            <AdminIcon name="external" />
            前台预览
          </router-link>
        </div>
      </div>
    </div>

    <div v-if="!selectedDirectionId" class="adm-card" style="text-align: center; padding: 36px">
      <p class="adm-muted">请选择上方的「线路」和「方向」来编辑车站报站内容。</p>
    </div>

    <template v-else>
      <div class="adm-toolbar">
        <div class="adm-toolbar__group">
          <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" @click="addBlankRow">
            <AdminIcon name="plus" />
            添加车站
          </button>
          <button type="button" class="adm-btn adm-btn--sm" @click="openCopyModal">
            <AdminIcon name="copy" />
            从其他方向复制
          </button>
          <button type="button" class="adm-btn adm-btn--sm" @click="openUrlImportModal">
            <AdminIcon name="download" />
            从 JSON URL 导入
          </button>
          <button type="button" class="adm-btn adm-btn--sm" @click="openPasteModal">
            <AdminIcon name="upload" />
            批量粘贴 / JSON 文件
          </button>
        </div>
        <div class="adm-toolbar__group">
          <label class="dest-toggle" title="仅兼容带 key1/key2 的旧链接筛选使用，默认隐藏">
            <input v-model="showDestination" type="checkbox" />
            显示过滤关键词
          </label>
          <button type="button" class="adm-btn adm-btn--sm" @click="$emit('manage-sites')">
            <AdminIcon name="pin" />
            站点管理
          </button>
          <button
            type="button"
            class="adm-btn adm-btn--sm"
            :disabled="loadingItems || saving"
            @click="loadItems"
          >
            <AdminIcon name="refresh" />
            重新加载
          </button>
        </div>
      </div>

      <div v-if="dirty" class="adm-alert adm-alert--warn">
        <AdminIcon name="warning" />
        <span
          >当前表格有未保存的修改，点击底部「保存本方向更改」后才会写入数据库并对前台生效。</span
        >
      </div>
      <div v-if="errorMessage" class="adm-alert adm-alert--error">{{ errorMessage }}</div>
      <p class="adm-muted station-no-tip">
        车站编号与中、英文站名统一在「站点管理」维护，此处只读展示（编号在同线路
        {{ selectedLinePrefix || '—' }}
        的所有方向共用）。改站名请点上方「站点管理」；手动改号或「一键反向编号」请前往
        <button type="button" class="station-no-renumber" @click="goSiteNumbers">
          站点管理 → 编号管理</button
        >。
      </p>

      <div class="adm-table-wrap stations-table-wrap">
        <table class="adm-table stations-table">
          <thead>
            <tr>
              <th style="width: 96px">顺序</th>
              <th style="width: 86px">车站编号</th>
              <th style="width: 96px">中文站名</th>
              <th style="width: 132px">英文站名</th>
              <th style="min-width: 200px">关联站点（换乘）</th>
              <th v-if="showDestination" style="min-width: 180px">过滤关键词 destination</th>
              <th :style="{ minWidth: isIntercityStyle ? '440px' : '280px' }">音频链接（URL）</th>
              <th style="width: 120px">试听 / 删除</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loadingItems">
              <td
                :colspan="showDestination ? 8 : 7"
                style="text-align: center; padding: 30px; color: #64748b"
              >
                正在加载车站…
              </td>
            </tr>
            <tr v-else-if="!items.length">
              <td
                :colspan="showDestination ? 8 : 7"
                style="text-align: center; padding: 30px; color: #64748b"
              >
                当前方向还没有车站记录，可点击「添加车站」逐条录入，或使用上方「从 JSON URL
                导入」批量导入。
              </td>
            </tr>
            <template v-else>
              <tr v-for="(row, index) in items" :key="row._key">
                <td data-label="顺序">
                  <div style="display: flex; align-items: center; gap: 4px">
                    <span class="adm-muted" style="min-width: 20px">{{ index + 1 }}</span>
                    <button
                      type="button"
                      class="adm-icon-btn"
                      title="上移"
                      :disabled="index === 0"
                      @click="moveRow(index, -1)"
                    >
                      <AdminIcon name="arrow-up" size="14" />
                    </button>
                    <button
                      type="button"
                      class="adm-icon-btn"
                      title="下移"
                      :disabled="index === items.length - 1"
                      @click="moveRow(index, 1)"
                    >
                      <AdminIcon name="arrow-down" size="14" />
                    </button>
                    <button
                      type="button"
                      class="adm-icon-btn"
                      title="置顶"
                      :disabled="index === 0"
                      @click="moveRowTop(index)"
                    >
                      <AdminIcon name="top" size="14" />
                    </button>
                  </div>
                </td>
                <td data-label="车站编号">
                  <span class="station-code-readonly">{{ fullStationCode(row) }}</span>
                </td>
                <td data-label="中文站名">
                  <span class="station-name-readonly station-name-zh">{{
                    rowDisplayNameZh(row) || '—'
                  }}</span>
                </td>
                <td data-label="英文站名">
                  <span class="station-name-readonly station-name-en">{{
                    rowDisplayNameEn(row) || '—'
                  }}</span>
                </td>
                <td data-label="关联站点（换乘）">
                  <select
                    class="adm-select site-bind-select"
                    :value="rowSiteSelectValue(row)"
                    aria-label="关联全局站点"
                    @change="onRowSiteChange(row, $event.target.value)"
                  >
                    <option :value="SITE_AUTO">自动匹配 / 创建</option>
                    <option :value="SITE_NONE">不关联</option>
                    <option v-for="site in sites" :key="site.id" :value="site.id">
                      {{ site.nameZh
                      }}{{ site.lines?.length ? `（${site.lines.length} 条线）` : '' }}
                    </option>
                  </select>
                  <div v-if="row.siteId && row.siteName" class="site-bind-hint">
                    当前：{{ row.siteName }}
                  </div>
                  <div v-else-if="row.siteId === undefined" class="site-bind-hint">
                    保存时按站名自动归并
                  </div>
                </td>
                <td v-if="showDestination" data-label="过滤关键词 destination">
                  <input
                    v-model="row.destinationText"
                    class="adm-input"
                    placeholder="多个用逗号分隔"
                    @input="dirty = true"
                  />
                </td>
                <td data-label="音频链接（URL）">
                  <div v-if="isIntercityStyle" class="audio-inputs">
                    <div class="audio-input-row">
                      <span class="audio-label">报站</span>
                      <input
                        v-model="row.audioUrl"
                        class="adm-input"
                        placeholder="https://... 报站音频 mp3"
                        @input="dirty = true"
                      />
                    </div>
                    <div class="audio-input-row">
                      <span class="audio-label">到站</span>
                      <input
                        v-model="row.arrivedAudioUrl"
                        class="adm-input"
                        placeholder="选填，留空则与报站音频相同"
                        @input="dirty = true"
                      />
                    </div>
                    <span v-if="!row.audioUrl.trim()" class="audio-warn">未填写报站音频链接</span>
                    <span v-else-if="!isHttpUrl(row.audioUrl)" class="audio-err"
                      >报站链接需以 http(s):// 开头</span
                    >
                  </div>
                  <div v-else class="audio-inputs">
                    <input
                      v-model="row.audioUrl"
                      class="adm-input"
                      placeholder="https://... 音频链接 mp3"
                      @input="dirty = true"
                    />
                    <span v-if="!row.audioUrl.trim()" class="audio-warn">未填写音频链接</span>
                    <span v-else-if="!isHttpUrl(row.audioUrl)" class="audio-err"
                      >链接需以 http(s):// 开头</span
                    >
                  </div>
                </td>
                <td data-label="试听 / 删除">
                  <div class="adm-actions">
                    <button
                      type="button"
                      class="adm-btn adm-btn--sm"
                      :disabled="!row.audioUrl.trim()"
                      title="试听该行音频（不写数据库）"
                      @click="togglePreview(row)"
                    >
                      <AdminIcon
                        :name="previewingKey === row._key && isPlaying ? 'stop' : 'play'"
                        size="13"
                      />
                      {{ previewingKey === row._key && isPlaying ? '停止' : '试听' }}
                    </button>
                    <button
                      type="button"
                      class="adm-btn adm-btn--sm adm-btn--danger"
                      title="从列表移除（保存后生效）"
                      @click="removeRow(index)"
                    >
                      移除
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="save-bar">
        <div class="save-bar__info">
          <span>共 {{ items.length }} 条车站记录</span>
          <span v-if="missingAudioCount" class="audio-warn">
            · {{ missingAudioCount }} 条尚未填写音频链接
          </span>
          <span v-if="dirty" class="adm-badge adm-badge--amber">未保存</span>
        </div>
        <div class="adm-actions">
          <button type="button" class="adm-btn" :disabled="!dirty || saving" @click="loadItems">
            放弃更改
          </button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="!dirty || saving"
            @click="saveBatch"
          >
            {{ saving ? '保存中…' : '保存本方向更改' }}
          </button>
        </div>
      </div>
    </template>

    <!-- 复制方向弹窗 -->
    <div v-if="copyModalOpen" class="adm-modal-mask" @click.self="copyModalOpen = false">
      <div class="adm-modal" role="dialog" aria-modal="true">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">从其他方向复制车站</h2>
          <button
            type="button"
            class="adm-icon-btn"
            aria-label="关闭"
            @click="copyModalOpen = false"
          >
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div v-if="modalError" class="adm-alert adm-alert--error">{{ modalError }}</div>
          <label class="adm-field" style="margin-bottom: 14px">
            <span class="adm-field__label">来源方向</span>
            <select v-model="copySourceId" class="adm-select">
              <option value="" disabled>请选择来源方向</option>
              <optgroup v-for="line in catalog.lines" :key="line.id" :label="line.nameZh">
                <option
                  v-for="dir in directionsOfLine(line.id)"
                  :key="dir.id"
                  :value="dir.id"
                  :disabled="dir.id === selectedDirectionId"
                >
                  {{ dir.titleCn }}{{ dir.section ? `（${dir.section}）` : '' }} ·
                  {{ dir.stationCount || 0 }} 站
                </option>
              </optgroup>
            </select>
          </label>
          <div class="adm-field">
            <span class="adm-field__label">导入方式</span>
            <label class="adm-check-row">
              <input v-model="importMode" type="radio" value="append" />
              <span>追加到当前列表末尾（保留已有记录）</span>
            </label>
            <label class="adm-check-row" style="margin-top: 6px">
              <input v-model="importMode" type="radio" value="replace" />
              <span>替换当前列表（清空表格现有内容后填入）</span>
            </label>
            <span class="adm-field__hint"
              >复制后会先放入下方编辑表格，确认无误再点击「保存本方向更改」。</span
            >
          </div>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" @click="copyModalOpen = false">取消</button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="modalBusy"
            @click="confirmCopy"
          >
            {{ modalBusy ? '复制中…' : '复制到编辑列表' }}
          </button>
        </div>
      </div>
    </div>

    <!-- JSON URL 导入弹窗 -->
    <div v-if="urlModalOpen" class="adm-modal-mask" @click.self="urlModalOpen = false">
      <div class="adm-modal" role="dialog" aria-modal="true">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">从 JSON URL 导入</h2>
          <button
            type="button"
            class="adm-icon-btn"
            aria-label="关闭"
            @click="urlModalOpen = false"
          >
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div v-if="modalError" class="adm-alert adm-alert--error">{{ modalError }}</div>
          <p class="adm-muted" style="margin-top: 0">
            支持包含 <code>stationRes</code> 数组的报站 JSON 地址（如旧站导出的方向
            JSON），由服务端代为抓取以避开跨域限制。
          </p>
          <div class="adm-color-row">
            <input
              v-model="importUrl"
              class="adm-input"
              placeholder="https://example.com/3-apn2pys.json"
            />
            <button
              type="button"
              class="adm-btn adm-btn--primary"
              style="white-space: nowrap"
              :disabled="modalBusy || !importUrl.trim()"
              @click="fetchImportUrl"
            >
              {{ modalBusy ? '抓取中…' : '抓取预览' }}
            </button>
          </div>

          <div v-if="urlPreviewItems" style="margin-top: 18px">
            <div class="adm-alert adm-alert--success">
              成功解析 {{ urlPreviewItems.length }} 条车站记录：
              <span
                >{{
                  urlPreviewItems
                    .slice(0, 8)
                    .map((item) => item.title)
                    .join('、')
                }}{{ urlPreviewItems.length > 8 ? '…' : '' }}</span
              >
            </div>
            <label class="adm-check-row">
              <input v-model="importMode" type="radio" value="append" />
              <span>追加到当前编辑列表</span>
            </label>
            <label class="adm-check-row" style="margin-top: 6px">
              <input v-model="importMode" type="radio" value="replace" />
              <span>替换当前编辑列表</span>
            </label>
          </div>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" @click="urlModalOpen = false">关闭</button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="!urlPreviewItems || !urlPreviewItems.length"
            @click="applyUrlImport"
          >
            加入编辑列表
          </button>
        </div>
      </div>
    </div>

    <!-- 批量粘贴 / 文件导入弹窗 -->
    <div v-if="pasteModalOpen" class="adm-modal-mask" @click.self="pasteModalOpen = false">
      <div class="adm-modal" role="dialog" aria-modal="true">
        <div class="adm-modal__header">
          <h2 class="adm-modal__title">批量粘贴 / 导入 JSON 文件</h2>
          <button
            type="button"
            class="adm-icon-btn"
            aria-label="关闭"
            @click="pasteModalOpen = false"
          >
            <AdminIcon name="close" />
          </button>
        </div>
        <div class="adm-modal__body">
          <div v-if="modalError" class="adm-alert adm-alert--error">{{ modalError }}</div>
          <p class="adm-muted" style="margin-top: 0">
            支持三种格式：
            <br />1. 标准 JSON：<code>{ "stationRes": [...] }</code> 或直接数组 <br />2.
            逐行文本：每行 <code>中文站名, 英文站名, 音频URL</code>（或 <code>站名 | URL</code>）
          </p>
          <input
            type="file"
            accept=".json,application/json"
            class="adm-input"
            style="margin-bottom: 12px"
            @change="handleFileChange"
          />
          <textarea
            v-model="pasteText"
            class="adm-textarea"
            placeholder="粘贴 JSON 或逐行站名数据…"
          />
          <div
            v-if="pastePreviewItems"
            class="adm-alert adm-alert--success"
            style="margin-top: 12px"
          >
            解析到 {{ pastePreviewItems.length }} 条记录，确认模式后点击下方按钮加入编辑列表。
          </div>
          <div style="margin-top: 12px; display: flex; gap: 18px">
            <label class="adm-check-row">
              <input v-model="importMode" type="radio" value="append" />
              <span>追加</span>
            </label>
            <label class="adm-check-row">
              <input v-model="importMode" type="radio" value="replace" />
              <span>替换当前列表</span>
            </label>
          </div>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn" @click="pasteModalOpen = false">取消</button>
          <button type="button" class="adm-btn" @click="parsePasteText">解析预览</button>
          <button
            type="button"
            class="adm-btn adm-btn--primary"
            :disabled="!pastePreviewItems || !pastePreviewItems.length"
            @click="applyPasteImport"
          >
            加入编辑列表
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import AdminIcon from '../AdminIcon.vue';
import { adminApi } from '@/api/admin-api';
import { useAudioPlayer } from '@/composables/useAudioPlayer';

const props = defineProps({
  catalog: { type: Object, default: () => ({ lines: [], directions: [] }) },
  preferredDirectionId: { type: String, default: '' },
});

const emit = defineEmits(['notify', 'refresh', 'manage-sites']);

const SITE_AUTO = '__auto__';
const SITE_NONE = '__none__';

const sites = ref([]);
const selectedLineId = ref('');
const selectedDirectionId = ref('');
const items = ref([]);
const loadingItems = ref(false);
const showDestination = ref(false);
const saving = ref(false);
const dirty = ref(false);
const errorMessage = ref('');

const { play, stop, isPlaying } = useAudioPlayer();
const previewingKey = ref('');

const modalError = ref('');
const modalBusy = ref(false);
const importMode = ref('append');

const copyModalOpen = ref(false);
const copySourceId = ref('');

const urlModalOpen = ref(false);
const importUrl = ref('');
const urlPreviewItems = ref(null);

const pasteModalOpen = ref(false);
const pasteText = ref('');
const pastePreviewItems = ref(null);

let rowKeySeed = 1;
const nextKey = () => `row-${rowKeySeed++}`;

const directionsOfLine = (lineId) =>
  props.catalog.directions
    .filter((dir) => dir.lineId === lineId)
    .slice()
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

const lineDirections = computed(() => directionsOfLine(selectedLineId.value));

const selectedDirection = computed(() =>
  props.catalog.directions.find((dir) => dir.id === selectedDirectionId.value),
);

const isIntercityStyle = computed(() => selectedDirection.value?.styleType === 'intercity');

const selectedLine = computed(() =>
  props.catalog.lines.find((line) => line.id === selectedLineId.value),
);
const selectedLinePrefix = computed(() =>
  String(
    selectedLine.value?.codePrefix || selectedLine.value?.num || selectedLine.value?.emblem || '',
  ).trim(),
);

const previewLocation = computed(() => ({
  path: isIntercityStyle.value ? '/stations/intercity' : '/stations/metro',
  query: { direction: selectedDirectionId.value },
}));

const missingAudioCount = computed(() => items.value.filter((row) => !row.audioUrl.trim()).length);

const normalizeStationNoDraft = (raw) => {
  if (raw === undefined || raw === null || raw === '') return '';
  const text = String(raw).trim();
  const suffix = text.includes('-') ? text.split('-').pop() : text;
  return /^\d+$/.test(suffix) ? String(Number(suffix)) : text;
};

const formatStationSeq = (value) => {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? String(num).padStart(2, '0') : '';
};

const fullStationCode = (row) => {
  if (!row.stationNo) return '—';
  return `${selectedLinePrefix.value || '线路'}-${formatStationSeq(row.stationNo)}`;
};

const toRow = (raw) => {
  const src = raw.src;
  const approach = raw.audioUrl ?? (src && typeof src === 'object' ? src.approach : src) ?? '';
  const arrived = raw.arrivedAudioUrl ?? (src && typeof src === 'object' ? src.arrived : '') ?? '';
  const dest = Array.isArray(raw.destination)
    ? raw.destination.join(',')
    : String(raw.destination || '')
        .replace(/^\[|\]$/g, '')
        .replace(/"/g, '');
  return {
    _key: nextKey(),
    id: raw.id || undefined,
    stationNo: normalizeStationNoDraft(raw.stationNo ?? raw.station_no ?? raw.stationCode),
    title: raw.title || '',
    subtitle: raw.subtitle || '',
    destinationText: dest,
    audioUrl: approach || '',
    arrivedAudioUrl: arrived || '',
    siteId: raw.siteId === undefined ? undefined : raw.siteId || null,
    siteName: raw.siteName || '',
  };
};

const loadSites = async () => {
  try {
    const data = await adminApi.getSites();
    sites.value = data.items || [];
  } catch {
    // 站点下拉加载失败不阻塞报站表格编辑，保存时会由服务端自动匹配
  }
};

const rowSiteSelectValue = (row) => {
  if (row.siteId === undefined) return SITE_AUTO;
  return row.siteId || SITE_NONE;
};

const matchedSiteForRow = (row) =>
  row.siteId ? sites.value.find((site) => site.id === row.siteId) || null : null;

const rowDisplayNameZh = (row) => matchedSiteForRow(row)?.nameZh || row.title || '';
const rowDisplayNameEn = (row) => {
  const site = matchedSiteForRow(row);
  if (site) return site.nameEn || row.subtitle || '';
  return row.subtitle || '';
};

const onRowSiteChange = (row, value) => {
  if (value === SITE_AUTO) {
    row.siteId = undefined;
    row.siteName = '';
  } else if (value === SITE_NONE) {
    row.siteId = null;
    row.siteName = '';
  } else {
    const site = sites.value.find((item) => item.id === value);
    row.siteId = value;
    row.siteName = site?.nameZh || '';
    if (site) {
      row.title = site.nameZh;
      if (site.nameEn) row.subtitle = site.nameEn;
    }
  }
  dirty.value = true;
};

const loadItems = async () => {
  if (!selectedDirectionId.value) return;
  stop();
  previewingKey.value = '';
  loadingItems.value = true;
  errorMessage.value = '';
  try {
    const data = await adminApi.getStations(selectedDirectionId.value);
    items.value = (data.items || []).map(toRow);
    dirty.value = false;
  } catch (error) {
    errorMessage.value = error?.message || '加载车站失败';
    items.value = [];
  } finally {
    loadingItems.value = false;
  }
};

watch(selectedDirectionId, (id, oldId) => {
  if (id && id !== oldId) {
    stop();
    previewingKey.value = '';
    loadItems();
  } else if (!id) {
    items.value = [];
  }
});

const onLineChange = () => {
  const dirs = lineDirections.value;
  selectedDirectionId.value = dirs[0]?.id || '';
};

const selectDirectionById = (id) => {
  const dir = props.catalog.directions.find((item) => item.id === id);
  if (dir) {
    selectedLineId.value = dir.lineId;
    selectedDirectionId.value = id;
  }
};

watch(
  [() => props.preferredDirectionId, () => props.catalog.directions],
  ([id]) => {
    if (id) selectDirectionById(id);
  },
  { immediate: true },
);

watch(
  () => props.catalog.directions,
  () => {
    if (!selectedDirectionId.value && selectedLineId.value) {
      const first = lineDirections.value[0];
      if (first) selectedDirectionId.value = first.id;
    }
  },
  { immediate: true },
);

const isHttpUrl = (value) => /^https?:\/\//i.test(String(value || '').trim());

const togglePreview = async (row) => {
  if (previewingKey.value === row._key && isPlaying.value) {
    stop();
    previewingKey.value = '';
    return;
  }
  previewingKey.value = row._key;
  await play(row.audioUrl.trim());
};

const addBlankRow = () => {
  const used = new Set(
    items.value
      .map((row) => Number(row.stationNo))
      .filter((num) => Number.isInteger(num) && num > 0),
  );
  let nextNo = items.value.length + 1;
  while (used.has(nextNo)) nextNo += 1;
  items.value.push({
    _key: nextKey(),
    stationNo: String(nextNo),
    title: '',
    subtitle: '',
    destinationText: '',
    audioUrl: '',
    arrivedAudioUrl: '',
    siteId: undefined,
    siteName: '',
  });
  dirty.value = true;
};

const moveRow = (index, delta) => {
  const target = index + delta;
  if (target < 0 || target >= items.value.length) return;
  const next = items.value.slice();
  [next[index], next[target]] = [next[target], next[index]];
  items.value = next;
  dirty.value = true;
};

const moveRowTop = (index) => {
  if (index <= 0) return;
  const next = items.value.slice();
  const [item] = next.splice(index, 1);
  next.unshift(item);
  items.value = next;
  dirty.value = true;
};

const removeRow = (index) => {
  items.value.splice(index, 1);
  dirty.value = true;
};

const appendOrReplaceRows = (rawItems, mode) => {
  const mapped = rawItems.map((item) =>
    toRow({
      ...item,
      id: undefined,
      stationNo: mode === 'append' ? null : (item.stationNo ?? item.station_no),
    }),
  );
  const combined = mode === 'replace' ? mapped : [...items.value, ...mapped];
  const used = new Set(
    combined.map((row) => Number(row.stationNo)).filter((num) => Number.isInteger(num) && num > 0),
  );
  let candidate = 1;
  for (const row of combined) {
    if (row.stationNo !== '') continue;
    while (used.has(candidate)) candidate += 1;
    row.stationNo = String(candidate);
    used.add(candidate);
  }
  items.value = combined;
  dirty.value = true;
};

const goSiteNumbers = () => {
  emit('manage-sites', { lineId: selectedLineId.value, openNumbers: true });
};

const saveBatch = async () => {
  errorMessage.value = '';
  for (let i = 0; i < items.value.length; i += 1) {
    const row = items.value[i];
    if (!rowDisplayNameZh(row).trim()) {
      errorMessage.value = `第 ${i + 1} 行没有可用站名，请在「关联站点」列选择站点（新站名请先在「站点管理」新增）`;
      return;
    }
    for (const url of [row.audioUrl, row.arrivedAudioUrl]) {
      if (url.trim() && !isHttpUrl(url.trim())) {
        errorMessage.value = `第 ${i + 1} 行存在非 http(s):// 开头的音频链接`;
        return;
      }
    }
  }

  const payload = items.value.map((row) => {
    const item = {
      id: row.id,
      stationNo: String(row.stationNo ?? '').trim() ? Number(row.stationNo) : null,
      title: rowDisplayNameZh(row).trim(),
      subtitle: rowDisplayNameEn(row).trim(),
      destination: row.destinationText
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean),
      audioUrl: row.audioUrl.trim(),
      arrivedAudioUrl: row.arrivedAudioUrl.trim(),
    };
    // 自动模式下不带 siteId，由服务端按中文站名匹配或创建全局站点
    if (row.siteId !== undefined) item.siteId = row.siteId;
    return item;
  });

  saving.value = true;
  try {
    const data = await adminApi.saveStationsBatch(selectedDirectionId.value, payload);
    items.value = (data.items || []).map(toRow);
    dirty.value = false;
    emit('notify', `已保存 ${data.items.length} 条车站记录并更新全局站点关联`);
    await loadSites();
    await emit('refresh');
  } catch (error) {
    errorMessage.value = error?.message || '保存失败';
  } finally {
    saving.value = false;
  }
};

const openCopyModal = () => {
  modalError.value = '';
  importMode.value = 'append';
  copySourceId.value = '';
  copyModalOpen.value = true;
};

const confirmCopy = async () => {
  modalError.value = '';
  if (!copySourceId.value) {
    modalError.value = '请选择来源方向';
    return;
  }
  modalBusy.value = true;
  try {
    const data = await adminApi.getStations(copySourceId.value);
    appendOrReplaceRows(data.items || [], importMode.value);
    copyModalOpen.value = false;
    emit('notify', '已复制到编辑列表，点击「保存本方向更改」后生效');
  } catch (error) {
    modalError.value = error?.message || '复制失败';
  } finally {
    modalBusy.value = false;
  }
};

const openUrlImportModal = () => {
  modalError.value = '';
  importUrl.value = '';
  urlPreviewItems.value = null;
  importMode.value = 'append';
  urlModalOpen.value = true;
};

const fetchImportUrl = async () => {
  modalError.value = '';
  modalBusy.value = true;
  try {
    const data = await adminApi.importJsonUrl(importUrl.value.trim());
    urlPreviewItems.value = data.items || [];
  } catch (error) {
    modalError.value = error?.message || '抓取失败';
    urlPreviewItems.value = null;
  } finally {
    modalBusy.value = false;
  }
};

const applyUrlImport = () => {
  if (!urlPreviewItems.value) return;
  appendOrReplaceRows(urlPreviewItems.value, importMode.value);
  urlModalOpen.value = false;
  emit('notify', '已导入到编辑列表，点击「保存本方向更改」后生效');
};

const openPasteModal = () => {
  modalError.value = '';
  pasteText.value = '';
  pastePreviewItems.value = null;
  importMode.value = 'append';
  pasteModalOpen.value = true;
};

const parseTextToStations = (text) => {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('请先粘贴内容或选择 JSON 文件');

  let list = null;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    list = Array.isArray(parsed) ? parsed : parsed.stationRes;
    if (!Array.isArray(list)) throw new Error('JSON 中未找到 stationRes 数组');
  } else {
    list = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(/\t|\||,/).map((part) => part.trim());
        if (parts.length === 2 && isHttpUrl(parts[1])) {
          return { title: parts[0], subtitle: '', audioUrl: parts[1] };
        }
        return { title: parts[0], subtitle: parts[1] || '', audioUrl: parts[2] || '' };
      });
  }

  return list.map((entry) => {
    const row = toRow(entry || {});
    if (!row.title) throw new Error('存在缺少 title（中文站名）的记录');
    return {
      title: row.title,
      stationNo: row.stationNo || undefined,
      subtitle: row.subtitle,
      destination: row.destinationText
        ? row.destinationText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      audioUrl: row.audioUrl,
      arrivedAudioUrl: row.arrivedAudioUrl,
    };
  });
};

const parsePasteText = () => {
  modalError.value = '';
  try {
    pastePreviewItems.value = parseTextToStations(pasteText.value);
  } catch (error) {
    modalError.value = `解析失败：${error?.message || '格式不正确'}`;
    pastePreviewItems.value = null;
  }
};

const handleFileChange = (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    pasteText.value = String(reader.result || '');
    parsePasteText();
  };
  reader.onerror = () => {
    modalError.value = '文件读取失败';
  };
  reader.readAsText(file, 'utf-8');
};

const applyPasteImport = () => {
  if (!pastePreviewItems.value) return;
  appendOrReplaceRows(pastePreviewItems.value, importMode.value);
  pasteModalOpen.value = false;
  emit('notify', '已加入编辑列表，点击「保存本方向更改」后生效');
};

const handleBeforeUnload = (event) => {
  if (dirty.value) {
    event.preventDefault();
    event.returnValue = '';
  }
};

onMounted(() => {
  loadSites();
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', handleBeforeUnload);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('beforeunload', handleBeforeUnload);
  }
  stop();
});
</script>

<style lang="scss" scoped>
.stations-table-wrap {
  max-height: 66vh;
  overflow: auto;
}

.stations-table th {
  position: sticky;
  top: 0;
  z-index: 2;
}

.audio-inputs {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.audio-input-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.audio-label {
  width: 28px;
  font-size: 0.8rem;
  color: #475569;
  flex-shrink: 0;
}

.station-no-tip {
  margin: 8px 0 12px;
  font-size: 0.84rem;
}

.dest-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.86rem;
  color: #475569;
  cursor: pointer;
  user-select: none;
}

.station-no-renumber {
  padding: 0;
  color: #1d4ed8;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
  background: none;
  border: 0;
}

.station-code-readonly {
  font-weight: 700;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.station-name-readonly {
  font-weight: 500;
  color: #0f172a;
  line-height: 1.35;
  word-break: break-word;
}

.station-name-zh {
  display: inline-block;
  max-width: 100%;
}

.station-name-en {
  display: inline-block;
  max-width: 100%;
  font-size: 0.86rem;
}

.site-bind-select {
  min-height: 36px;
  font-size: 0.85rem;
}

.site-bind-hint {
  margin-top: 4px;
  font-size: 0.75rem;
  color: #64748b;
}

.audio-warn {
  font-size: 0.76rem;
  color: #b45309;
}

.audio-err {
  font-size: 0.76rem;
  color: #dc2626;
}

.save-bar {
  position: sticky;
  bottom: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 16px;
  padding: 14px 18px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  box-shadow: 0 8px 24px rgb(15 23 42 / 10%);
}

.save-bar__info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 0.88rem;
  color: #334155;
}

@media (max-width: 900px) {
  /* 手机上表格变成卡片流，取消内部滚动，跟页面一起滚 */
  .stations-table-wrap {
    max-height: none;
    overflow: visible;
  }

  .stations-table th {
    position: static;
  }

  .audio-label {
    width: 32px;
  }

  .site-bind-select {
    min-height: 42px;
    font-size: 16px;
  }

  .save-bar {
    bottom: 0;
    gap: 10px;
    padding: 12px 14px calc(12px + env(safe-area-inset-bottom));
  }

  .save-bar__info {
    font-size: 0.84rem;
  }

  .save-bar .adm-actions {
    width: 100%;
  }

  .save-bar .adm-actions .adm-btn {
    flex: 1 1 0;
    justify-content: center;
  }
}
</style>
