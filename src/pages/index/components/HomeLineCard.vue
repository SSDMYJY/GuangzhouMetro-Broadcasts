<template>
  <component
    :is="isDisabled ? 'div' : RouterLink"
    class="line-tile"
    :class="[
      `line-tile--${line.category}`,
      {
        'line-tile--disabled': isDisabled,
        'line-tile--intercity': line.category === LINE_CATEGORIES.INTERCITY,
      },
    ]"
    :style="tileStyle"
    :to="isDisabled ? undefined : line.to"
    :aria-label="
      isDisabled
        ? `${line.nameZh}（${line.nameEn}）整理中`
        : `进入${line.nameZh}（${line.nameEn}）选择方向`
    "
    :aria-disabled="isDisabled ? 'true' : undefined"
  >
    <span
      v-if="line.num"
      class="line-tile__num"
      :class="{ 'line-tile__num--letters': /^[A-Za-z]+$/.test(line.num) }"
    >
      {{ line.num }}
    </span>

    <span class="line-tile__col" :class="{ 'line-tile__col--solo': !line.num }">
      <span class="line-tile__cn">{{ tileCn }}</span>
      <span class="line-tile__en">{{ tileEn }}</span>
    </span>
  </component>
</template>

<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { LINE_CATEGORIES, LINE_STATUS } from '@/data/home-lines';

const props = defineProps({
  line: {
    type: Object,
    required: true,
  },
});

const isDisabled = computed(() => !props.line.to || props.line.status === LINE_STATUS.UPCOMING);

const tileCn = computed(() => (props.line.num ? props.line.unit : props.line.nameZh));
const tileEn = computed(() => props.line.tileEn || props.line.nameEn);

const tileStyle = computed(() => {
  if (isDisabled.value) {
    return { backgroundColor: '#808080', color: '#FFFFFF' };
  }
  return {
    backgroundColor: props.line.color,
    color: props.line.textColor || '#FFFFFF',
  };
});
</script>

<style lang="scss" scoped>
/* 按旧版 .line 样式还原：总宽 147.5px（280rpx + 左右 padding）、高 4.5834rem、圆角 20rpx */
.line-tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 147.5px;
  height: 4.5834rem;
  margin: 0;
  padding: 0 5px 0 2.5px;
  border-radius: 10px;
  color: #ffffff;
  text-align: center;
  text-decoration: none;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    filter 0.18s ease;
}

.line-tile--intercity {
  width: 327.5px;
  min-width: 0;
}

.line-tile:not(.line-tile--disabled):hover {
  filter: brightness(1.03);
  transform: translateY(-2px);
  box-shadow: 0 10px 22px -10px rgb(15 23 42 / 45%);
}

.line-tile:not(.line-tile--disabled):focus-visible {
  outline: 3px solid #2563eb;
  outline-offset: 3px;
}

.line-tile--disabled {
  background-color: #808080;
  color: #ffffff;
  cursor: default;
}

.line-tile__num {
  flex-shrink: 0;
  font-family: Arial, 'Helvetica Neue', sans-serif;
  font-size: 4rem;
  font-weight: 400;
  line-height: 1;
}

.line-tile__num--letters {
  font-size: 2.85rem;
}

.line-tile__col {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin-left: 2px;
  line-height: 1.15;
}

.line-tile__cn {
  font-family: '黑体', 'SimHei', 'Microsoft YaHei', sans-serif;
  font-size: 2rem;
  font-weight: 400;
  line-height: 1.15;
  white-space: nowrap;
}

.line-tile__en {
  margin-top: 2px;
  font-family: Arial, 'Helvetica Neue', sans-serif;
  font-size: 1.2rem;
  line-height: 1.15;
  white-space: nowrap;
}

.line-tile__col--solo {
  margin-left: 0;
}

.line-tile__col--solo .line-tile__cn {
  font-size: 2.3rem;
}

.line-tile__col--solo .line-tile__en {
  font-size: 1.25rem;
}

.line-tile--intercity .line-tile__col--solo .line-tile__cn {
  font-size: 2.1rem;
}

.line-tile--intercity .line-tile__col--solo .line-tile__en {
  font-size: 1.1rem;
}

@media (prefers-reduced-motion: reduce) {
  .line-tile {
    transition: none;
  }

  .line-tile:not(.line-tile--disabled):hover {
    transform: none;
  }
}
</style>
