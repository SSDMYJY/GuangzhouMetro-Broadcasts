<template>
  <span class="adm-modal-anchor" aria-hidden="true"></span>
  <div
    ref="dialogRef"
    class="adm-modal"
    :class="{ 'adm-modal--wide': wide }"
    popover="auto"
    role="dialog"
    aria-modal="true"
    :aria-labelledby="titleId"
    @beforetoggle="onBeforeToggle"
    @toggle="onToggle"
  >
    <div class="adm-modal__header">
      <h2 :id="titleId" class="adm-modal__title">
        <slot name="title">{{ title }}</slot>
      </h2>
      <button
        type="button"
        class="adm-icon-btn"
        :aria-label="closeLabel"
        :disabled="closeDisabled"
        @click="requestClose"
      >
        <AdminIcon name="close" />
      </button>
    </div>
    <div class="adm-modal__body">
      <slot />
    </div>
    <div v-if="$slots.footer" class="adm-modal__footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
import AdminIcon from './AdminIcon.vue';

defineOptions({ inheritAttrs: false });

const props = defineProps({
  title: { type: String, default: '' },
  wide: { type: Boolean, default: false },
  closeDisabled: { type: Boolean, default: false },
  closeLabel: { type: String, default: '关闭' },
});

const emit = defineEmits(['close']);

const titleId = `adm-modal-title-${useId()}`;
const dialogRef = ref(null);

const isOpen = (el) => Boolean(el?.matches?.(':popover-open'));

onMounted(() => {
  const el = dialogRef.value;
  if (!el || typeof el.showPopover !== 'function') return;
  if (!isOpen(el)) el.showPopover();
});

onBeforeUnmount(() => {
  const el = dialogRef.value;
  if (!el || typeof el.hidePopover !== 'function') return;
  if (isOpen(el)) el.hidePopover();
});

const onBeforeToggle = (event) => {
  if (event.newState === 'closed' && props.closeDisabled) event.preventDefault();
};

const onToggle = (event) => {
  if (event.newState === 'closed') emit('close');
};

const requestClose = () => {
  if (props.closeDisabled) return;
  const el = dialogRef.value;
  if (el && typeof el.hidePopover === 'function' && isOpen(el)) {
    el.hidePopover();
  } else {
    emit('close');
  }
};
</script>
