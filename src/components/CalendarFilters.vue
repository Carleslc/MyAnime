<template>
  <div v-if="userFetched || hasFilters || openFilter" class="calendar-filters row items-center justify-end">
    <status-select
      v-if="typeFilter.length !== filterConfig.animeTypes.length || openFilter === 'type'"
      v-model="typeFilter"
      icon="tv"
      stack-label
      :label="$t('animeType')"
      :options="filterConfig.animeTypes"
      :reset-label="$t('schedule.allTypes')"
      @popup-show="openFilter = 'type'"
      @popup-hide="openFilter = null"
    />
    <status-select
      v-if="genreFilter.length || openFilter === 'genre'"
      v-model="genreFilter"
      icon="movie_filter"
      stack-label
      options-dense
      and
      :label="$t('genre')"
      :options="filterConfig.genres"
      :reset-label="$t('schedule.anyGenre')"
      @popup-show="openFilter = 'genre'"
      @popup-hide="openFilter = null"
    />
    <div v-if="userFetched" class="row items-center no-wrap">
      <q-spinner v-if="checkingLists" size="18px" />
      <q-toggle
        dark
        color="accent"
        :model-value="onlyMine"
        :label="$t('schedule.onlyMine')"
        @update:model-value="$emit('toggle', $event)"
      />
    </div>
  </div>
</template>

<script>
import { mapFields } from 'vuex-map-fields';
import { mapGetters, mapState } from 'vuex';

export default {
  inject: ['filterConfig'],
  props: { onlyMine: Boolean, checkingLists: Boolean },
  emits: ['toggle'],
  data: () => ({ openFilter: null }),
  computed: {
    ...mapState('store', ['userFetched']),
    ...mapGetters('store', ['hasFilters']),
    ...mapFields('store', ['typeFilter', 'genreFilter']),
  },
};
</script>

<style lang="scss">
.calendar-filters {
  margin-left: auto;
  max-width: 100%;
  gap: 8px 12px;
  .q-field {
    min-width: 0;
    flex: 1 1 230px;
    width: 260px;
    max-width: 100%;
  }
  .q-field__control {
    border-radius: 10px;
  }
  .q-field__native {
    overflow-wrap: anywhere;
  }
  @media (max-width: 540px) {
    &:has(.q-field) {
      width: 100%;
    }
  }
}
</style>
