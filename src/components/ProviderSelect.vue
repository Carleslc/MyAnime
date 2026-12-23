<template>
  <q-select
    ref="providerSelect"
    v-model="provider"
    dense
    :standout="standout ? standout : true"
    :dark="dark"
    options-selected-class="filter-options"
    :options-dark="false"
    :options="providers"
    :virtual-scroll-slice-size="providers.length"
    :aria-label="$t('selectProvider')"
    :options-dense="optionsDense"
    @keydown="reorderWithKeyboard"
    @popup-hide="disableSorting"
  >
    <template v-slot:prepend>
      <q-icon v-if="icon" name="cast" />
      <q-avatar v-else rounded size="sm">
        <img draggable="false" :src="provider.value.icon" :alt="provider.label" />
      </q-avatar>
      <q-tooltip v-if="tooltip" transition-show="fade" transition-hide="fade">
        <div v-html="help" />
      </q-tooltip>
    </template>
    <template v-slot:option="scope">
      <q-item
        :key="scope.opt.label"
        v-bind="scope.itemProps"
        class="provider-option"
        @vue:mounted="scope.index === 0 && enableSorting($event.el)"
      >
        <q-item-section avatar>
          <q-avatar rounded size="sm">
            <img draggable="false" :src="scope.opt.value.icon" alt="" />
          </q-avatar>
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ scope.opt.label }}</q-item-label>
        </q-item-section>
        <q-item-section side class="provider-handle" :title="$t('dragProvider')" @mousedown.prevent @click.stop>
          <q-icon name="drag_indicator" size="20px" />
        </q-item-section>
      </q-item>
    </template>
    <template v-if="provider && icon" v-slot:after>
      <tooltip-button flat dense :href="providerUrl" target="_blank" :tooltip="provider.label" below :align-end="alignTooltipEnd">
        <q-avatar rounded size="sm">
          <img draggable="false" :src="provider.value.icon" :alt="provider.label" />
        </q-avatar>
      </tooltip-button>
    </template>
  </q-select>
</template>

<script>
import TooltipButton from '@/components/TooltipButton.vue';
import Sortable from 'sortablejs';
import { mapGetters, mapMutations } from 'vuex';
import { nl2br } from '@/utils/strings';
import bind from '@/mixins/bind';

export default {
  components: { TooltipButton },
  mixins: [bind('provider', Object)],
  props: {
    alignTooltipEnd: Boolean,
    icon: {
      type: Boolean,
      default: false,
    },
    optionsDense: {
      type: Boolean,
      default: false,
    },
    dark: {
      type: Boolean,
      default: false,
    },
    tooltip: {
      type: Boolean,
      default: true,
    },
    standout: {
      type: String,
      default: undefined,
    },
  },
  computed: {
    ...mapGetters('store', ['providers']),
    providerUrl() {
      return this.provider.value.url;
    },
    help() {
      return nl2br([this.$t('providerSelect').trim(), this.$t('dragProvider')].join('\n'));
    },
  },
  beforeUnmount() {
    this.disableSorting();
  },
  methods: {
    ...mapMutations('store', ['moveProvider']),
    disableSorting() {
      this.sortable?.destroy();
      this.sortable = null;
    },
    enableSorting(row) {
      // QSelect renders its list in a separate popup, including on mobile.
      const list = row.parentElement;
      if (this.sortable?.el === list) return;
      this.disableSorting();
      this.sortable = Sortable.create(list, {
        handle: '.provider-handle',
        draggable: '.provider-option',
        animation: 150,
        forceFallback: true,
        // A transformed Quasar popup changes the origin of fixed-position children.
        fallbackOnBody: true,
        fallbackTolerance: 4,
        onStart: ({ item }) => {
          item.dataset.moving = '';
        },
        onEnd: ({ item, oldIndex, newIndex }) => {
          delete item.dataset.moving;
          if (oldIndex === newIndex) return;
          // Restore Vue's DOM order before applying the keyed update.
          item.remove();
          list.insertBefore(item, list.children[oldIndex] || null);
          this.moveOption(oldIndex, newIndex);
        },
      });
    },
    reorderWithKeyboard(event) {
      if (!this.sortable || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      // Keep the global ArrowDown shortcut from opening a second selector.
      event.stopPropagation();
      if (!event.altKey) return;
      const from = this.$refs.providerSelect.getOptionIndex();
      if (from < 0) return;
      event.preventDefault();
      this.moveOption(from, from + (event.key === 'ArrowUp' ? -1 : 1));
    },
    moveOption(from, to) {
      if (to < 0 || to >= this.providers.length) return;
      this.moveProvider({ from, to });
      this.$nextTick(() => {
        this.$refs.providerSelect.setOptionIndex(to);
        this.$refs.providerSelect.scrollTo(to);
      });
    },
    showPopup() {
      this.$refs.providerSelect.showPopup();
    },
  },
};
</script>

<style lang="scss">
.provider-option {
  padding-right: 0;

  .provider-handle {
    align-self: stretch;
    align-items: center;
    width: 44px;
    padding: 0;
    color: $grey-6;
    cursor: grab;
    touch-action: none;

    &:hover,
    &:active {
      color: $secondary;
    }

    &:active {
      cursor: grabbing;
    }
  }

  &[data-moving] {
    background: rgba($secondary, 0.12);
    color: $secondary;
    > * {
      opacity: 0.3;
    }
  }

  &.sortable-fallback {
    background: white;
    opacity: 0.95 !important; // Override Sortable’s inline opacity while dragging.
    color: $primary;
    box-shadow: $shadow-6;
    border-radius: 4px;
  }
}
</style>
