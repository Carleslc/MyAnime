<template>
  <div
    class="tooltip-button"
    @pointerenter="dismissed = false"
    @focusin="dismissed = false"
    @click="dismissed = true"
  >
    <q-btn draggable="false" @dragstart.prevent v-bind="$attrs" :aria-describedby="dismissed ? undefined : tipId">
      <slot />
    </q-btn>
    <div
      :id="tipId"
      role="tooltip"
      :aria-hidden="dismissed || undefined"
      class="button-tip shadow-2"
      :class="{ 'tip-below': below, 'tip-end': alignEnd }"
    >
      <slot name="tooltip">{{ tooltip }}</slot>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';

defineOptions({ inheritAttrs: false });
defineProps({
  tooltip: String,
  below: Boolean,
  alignEnd: Boolean,
});
const tipId = useId();
const dismissed = ref(false);

// Escape should also dismiss a pointer-only tooltip when focus is elsewhere.
function onKeydown(event) {
  if (event.key === 'Escape') dismissed.value = true;
}

onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<style lang="scss">
.tooltip-button {
  position: relative;
  display: flex;

  .button-tip {
    opacity: 0;
    visibility: hidden;
    transition: opacity var(--q-transition-duration) ease-out, visibility var(--q-transition-duration);
    position: absolute;
    bottom: calc(100% + 8px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 1;
    background: $dark;
    line-height: 1.5;
    width: max-content;
    max-width: min(300px, 100vw - 32px);
    padding: 6px 10px;
    border-radius: 4px;
    text-align: center;
    color: white;
    pointer-events: none;
  }

  .tip-below {
    bottom: auto;
    top: calc(100% + 8px);
  }

  .tip-end {
    right: 8px;
    left: auto;
    transform: none;
  }

  .q-btn:is(:hover, :focus-visible, :active) + .button-tip:not([aria-hidden]) {
    opacity: 1;
    visibility: visible;
  }
}

.q-footer .button-tip {
  background: $primary;
}
</style>
