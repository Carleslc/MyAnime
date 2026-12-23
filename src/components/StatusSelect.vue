<template>
  <q-select
    ref="statusSelect"
    v-model="selected"
    multiple
    dense
    standout
    dark
    emit-value
    :options-dense="optionsDense"
    :options-dark="false"
    :options="options"
    popup-content-class="filter-options"
  >
    <template v-slot:prepend>
      <q-icon v-if="icon" :name="icon" />
      <q-tooltip v-if="caption" transition-show="fade" transition-hide="fade">
        {{ caption }}
      </q-tooltip>
    </template>
    <template v-if="resetLabel" #append>
      <q-btn
        flat
        round
        dense
        icon="close"
        size="sm"
        :aria-label="resetLabel"
        @mousedown.prevent
        @click.stop="selected = emptyMeansAny ? [] : options.map(optValue)"
      />
    </template>
    <template #selected>
      <span class="row no-wrap items-center full-width">
        <span class="col ellipsis">{{ summary }}</span>
        <span v-if="extra" class="q-ml-xs text-caption">+{{ extra }}</span>
      </span>
    </template>
  </q-select>
</template>

<script>
import bind from '@/mixins/bind';

export default {
  mixins: [bind('selected', Array)],
  props: {
    options: {
      type: Array,
      required: true,
    },
    optionsDense: {
      type: Boolean,
      default: false,
    },
    icon: {
      type: String,
      default: '',
    },
    resetLabel: String,
    caption: {
      type: String,
      default: '',
    },
    emptyMeansAny: {
      type: Boolean,
      default: false,
    },
  },
  computed: {
    allSelected() {
      return this.selected.length === this.options.length || (this.emptyMeansAny && !this.selected.length);
    },
    summary() {
      if (this.allSelected) return this.$t(this.emptyMeansAny ? 'any' : 'all');
      const first = this.options.find(this.isSelected);
      return first ? this.label(first) : this.$t('none');
    },
    extra() {
      return this.allSelected ? 0 : Math.max(0, this.selected.length - 1);
    },
  },
  methods: {
    isSelected(option) {
      return this.selected.includes(this.optValue(option));
    },
    optValue(option) {
      if (option instanceof Object) {
        return option.value;
      }
      return option;
    },
    label(option) {
      if (option instanceof Object) {
        return option.label;
      }
      return option;
    },
  },
};
</script>
