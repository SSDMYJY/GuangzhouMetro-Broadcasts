<template>
  <div v-if="stations.length" class="line-map" :style="{ '--line-map-color': resolvedLineColor }">
    <div class="line-map__inner">
      <div v-if="hasAnyTransfer" class="line-map__badges-row">
        <div
          v-for="(item, index) in codeNodes"
          :key="`${item.title}-badges-${index}`"
          class="line-map__badges-cell"
        >
          <div
            v-if="item.transferLines.length"
            class="line-map__transfer-badges"
            role="group"
            :aria-label="`可换乘线路：${item.transferLines.map((line) => line.nameZh).join('、')}`"
          >
            <div
              v-for="(line, lineIndex) in item.transferLines"
              :key="line.id || `${line.nameZh}-${lineIndex}`"
              class="line-map__badge-box"
              :style="badgeBoxStyle(line)"
              @click.prevent
            >
              <HomeLineCard :line="badgeLine(line)" />
            </div>
          </div>
        </div>
      </div>

      <div v-if="hasAnyTransfer" class="line-map__stems-row" aria-hidden="true">
        <div
          v-for="(item, index) in codeNodes"
          :key="`${item.title}-stems-${index}`"
          class="line-map__stems-cell"
        >
          <span
            v-for="(color, colorIndex) in item.stemColors"
            :key="`${color}-${colorIndex}`"
            class="line-map__stem"
            :style="{ backgroundColor: color }"
          />
        </div>
      </div>

      <div class="line-map__rail">
        <div
          v-for="(item, index) in codeNodes"
          :key="`${item.title}-${index}`"
          class="line-map__station"
        >
          <div
            class="line-map__code"
            :data-code="item.code"
            :title="`${item.code} ${item.title}`"
            :aria-label="`车站编号 ${item.code}，${item.title}`"
          >
            <span class="line-map__line-num">{{ item.linePrefix }}</span>
            <span class="line-map__seq">{{ item.seqText }}</span>
          </div>
        </div>
      </div>

      <div class="line-map__labels-row">
        <div
          v-for="(item, index) in codeNodes"
          :key="`${item.title}-label-${index}`"
          class="line-map__label"
        >
          <span class="line-map__title">{{ item.title }}</span>
          <span v-if="item.subtitle" class="line-map__subtitle">{{ item.subtitle }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import HomeLineCard from '@/pages/index/components/HomeLineCard.vue';

const props = defineProps({
  stations: {
    type: Array,
    default: () => [],
  },
  lineNum: {
    type: String,
    default: '',
  },
  lineColor: {
    type: String,
    default: '',
  },
});

const resolvedLineColor = computed(() => {
  const color = props.lineColor || props.stations[0]?.lineColor || '';
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#00629B';
});

const linePrefix = computed(() => {
  const raw =
    props.lineNum ||
    props.stations[0]?.lineNum ||
    props.stations[0]?.stationCode?.split('-')[0] ||
    '';
  return String(raw).trim();
});

const formatSequence = (value, index) => {
  const raw =
    value ??
    (props.stations[index]?.stationCode
      ? String(props.stations[index].stationCode).split('-').pop()
      : null);
  const num = Number(raw);
  if (Number.isInteger(num) && num > 0) return String(num).padStart(2, '0');
  return String(index + 1).padStart(2, '0');
};

const sortTransferLines = (lines = []) =>
  [...lines].sort((a, b) => (Number(b?.sortOrder) || 0) - (Number(a?.sortOrder) || 0));

const codeNodes = computed(() =>
  props.stations.map((item, index) => {
    const seqText = formatSequence(item.stationNo, index);
    const prefix = linePrefix.value || item.linePrefix || '—';
    const transferLines = sortTransferLines(
      Array.isArray(item.transferLines) ? item.transferLines.filter(Boolean) : [],
    );
    const transferColors = Array.isArray(item.transferColors) ? item.transferColors : [];
    return {
      title: item.title,
      subtitle: item.subtitle || '',
      linePrefix: prefix,
      seqText,
      code: `${prefix}-${seqText}`,
      transferLines,
      stemColors: transferLines.length
        ? transferLines.map((line) => line.color || resolvedLineColor.value)
        : transferColors,
    };
  }),
);

const hasAnyTransfer = computed(() => codeNodes.value.some((item) => item.stemColors.length > 0));

const BADGE_SCALE = 0.72;
const INTERCITY_BADGE_SCALE = 0.32;

// 整卡等比缩放 HomeLineCard，保持内部数字、「号线」与英文行的原始比例
const badgeScale = (line) => (line.category === 'intercity' ? INTERCITY_BADGE_SCALE : BADGE_SCALE);

const badgeBoxStyle = (line) => {
  const scale = badgeScale(line);
  const width = line.category === 'intercity' ? 327.5 : 147.5;
  return {
    '--badge-scale': scale,
    width: `calc(${width}px * ${scale})`,
    height: `calc(4.5834rem * ${scale})`,
  };
};

// HomeLineCard 对 status=upcoming 或缺少 to 的线路会置灰；换乘牌始终使用线路自身颜色
const badgeLine = (line) => ({
  ...line,
  category: line.category === 'intercity' ? 'intercity' : 'metro',
  to: line.to || '#',
  status: 'live',
});
</script>

<style lang="scss" scoped>
.line-map {
  display: flex;
  align-items: flex-start;
  box-sizing: border-box;
  width: 100%;
  margin-bottom: 12px;
  padding: 16px 0 14px;
  overflow-x: auto;
  background-color: #ffffff;
  border-bottom: 1px solid #e7ebf0;
  white-space: nowrap;
}

.line-map__inner {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  box-sizing: border-box;
  width: max-content;
  margin-inline: auto;
  padding: 0 18px;
}

.line-map__badges-row,
.line-map__stems-row,
.line-map__rail,
.line-map__labels-row {
  display: inline-flex;
}

.line-map__badges-row {
  align-items: flex-end;
}

.line-map__badges-cell {
  display: flex;
  flex: 0 0 120px;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  box-sizing: border-box;
  width: 120px;
}

.line-map__transfer-badges {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}

.line-map__badge-box {
  flex-shrink: 0;
  overflow: hidden;
  cursor: default;
}

.line-map__badge-box :deep(.line-tile) {
  transform: scale(var(--badge-scale));
  transform-origin: top left;
  pointer-events: none;
}

.line-map__badge-box :deep(.line-tile:not(.line-tile--disabled):hover) {
  transform: scale(var(--badge-scale));
  box-shadow: none;
}

.line-map__stems-row {
  height: 24px;
}

.line-map__stems-cell {
  display: flex;
  flex: 0 0 120px;
  align-items: stretch;
  justify-content: center;
  gap: 3px;
  width: 120px;
}

.line-map__stem {
  width: 7px;
  border-radius: 1px 1px 0 0;
}

.line-map__rail {
  position: relative;
  align-items: flex-start;
}

.line-map__rail::before {
  position: absolute;
  top: 15px;
  right: 60px;
  left: 60px;
  height: 6px;
  background-color: var(--line-map-color);
  border-radius: 999px;
  transform: translateY(-50%);
  content: '';
}

.line-map__station {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 0 0 120px;
  align-items: center;
  justify-content: center;
  width: 120px;
}

.line-map__code {
  position: relative;
  display: inline-flex;
  align-items: stretch;
  box-sizing: border-box;
  height: 30px;
  overflow: hidden;
  color: #1f2937;
  font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif;
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  background-color: #ffffff;
  border: 2px solid var(--line-map-color);
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
}

.line-map__line-num,
.line-map__seq {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 8px;
}

.line-map__seq {
  padding: 0 8px;
  border-left: 2px solid var(--line-map-color);
}

.line-map__labels-row {
  align-items: flex-start;
}

.line-map__label {
  display: flex;
  flex: 0 0 120px;
  flex-direction: column;
  align-items: center;
  box-sizing: border-box;
  width: 120px;
  padding: 10px 4px 0;
  text-align: center;
  white-space: normal;
}

.line-map__title,
.line-map__subtitle {
  display: block;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.line-map__title {
  color: #1f2937;
  font-family: 'Source Han Sans CN', '思源黑体', '黑体', 'SimHei', 'Microsoft YaHei', sans-serif;
  font-size: 16px;
  font-weight: 700;
  line-height: 22px;
}

.line-map__subtitle {
  margin-top: 2px;
  color: #4b5563;
  font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif;
  font-size: 12px;
  line-height: 16px;
  overflow-wrap: break-word;
}
</style>
