<template>
  <div v-if="stations.length" class="line-map" :style="{ '--line-map-color': resolvedLineColor }">
    <div class="line-map__inner">
      <div class="line-map__labels-row">
        <div
          v-for="(item, index) in stations"
          :key="item.id || `${item.title}-${index}`"
          class="line-map__label"
        >
          <span class="line-map__title">{{ item.title }}</span>
          <span v-if="item.subtitle" class="line-map__subtitle">{{ item.subtitle }}</span>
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
          <div
            v-if="item.transferColors.length"
            class="line-map__transfers"
            aria-label="可换乘线路色标"
          >
            <span
              v-for="(color, colorIndex) in item.transferColors"
              :key="`${color}-${colorIndex}`"
              class="line-map__transfer-bar"
              :style="{ backgroundColor: color }"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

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

const codeNodes = computed(() =>
  props.stations.map((item, index) => {
    const seqText = formatSequence(item.stationNo, index);
    return {
      title: item.title,
      linePrefix: linePrefix.value || item.linePrefix || '—',
      seqText,
      code: `${linePrefix.value || item.linePrefix || '—'}-${seqText}`,
      transferColors: Array.isArray(item.transferColors) ? item.transferColors : [],
    };
  }),
);
</script>

<style lang="scss" scoped>
.line-map {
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
  display: inline-flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 100%;
  padding: 0 18px;
}

.line-map__labels-row {
  display: inline-flex;
  align-items: flex-end;
}

.line-map__label {
  display: flex;
  flex: 0 0 116px;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  box-sizing: border-box;
  width: 116px;
  min-height: 52px;
  padding: 0 6px 10px;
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
  font-size: 14px;
  font-weight: 600;
  line-height: 19px;
}

.line-map__subtitle {
  margin-top: 2px;
  color: #697386;
  font-size: 11px;
  line-height: 14px;
}

.line-map__rail {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
}

.line-map__rail::before {
  position: absolute;
  top: 19px;
  right: 24px;
  left: 24px;
  height: 7px;
  background-color: var(--line-map-color);
  border-radius: 999px;
  transform: translateY(-50%);
  content: '';
}

.line-map__station {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 0 0 116px;
  flex-direction: column;
  align-items: center;
  width: 116px;
}

.line-map__code {
  display: inline-flex;
  align-items: stretch;
  box-sizing: border-box;
  height: 38px;
  overflow: hidden;
  color: #1f2937;
  font-size: 18px;
  font-weight: 700;
  line-height: 1;
  background-color: #ffffff;
  border: 3px solid var(--line-map-color);
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
}

.line-map__line-num,
.line-map__seq {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 10px;
}

.line-map__seq {
  padding: 0 11px;
  border-left: 2px solid var(--line-map-color);
}

.line-map__transfers {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  gap: 4px;
  height: 16px;
  padding-top: 4px;
}

.line-map__transfer-bar {
  width: 3px;
  height: 12px;
  border-radius: 1px;
}
</style>
