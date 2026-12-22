<template>
  <div class="season-calendar">
    <div class="season-picker schedule-week" role="group" :aria-label="$t('schedule.seasons')">
      <q-btn
        v-for="option in options"
        :key="option.key"
        flat
        no-caps
        class="schedule-day"
        :aria-pressed="season.key === option.key"
        @click="option.key !== season.key && $emit('select', option.key)"
      >
        <q-icon :name="option.icon" size="24px" />
        <span class="column items-center">
          <span class="season-name">{{ $t('schedule.' + option.name) }}</span>
          <span class="season-year">{{ option.year }}</span>
        </span>
      </q-btn>
    </div>

    <div v-if="loading && !items.length" class="text-center q-my-xl" role="status">
      <q-spinner-dots size="48px" />
    </div>
    <q-banner v-else-if="failed" rounded dark class="schedule-notice q-mt-md" role="status">
      {{ $t('catalogue.failed') }}
      <template #action>
        <q-btn flat no-caps icon="refresh" :loading="loading" :label="$t('catalogue.retry')" @click="load" />
        <q-btn
          flat
          no-caps
          icon-right="open_in_new"
          label="MyAnimeList"
          target="_blank"
          rel="noopener"
          :href="'https://myanimelist.net/anime/season/' + season.year + '/' + season.name"
        />
      </template>
    </q-banner>
    <p v-else-if="!items.length" class="text-center q-my-xl" role="status">{{ $t('schedule.noSeason') }}</p>

    <template v-if="items.length">
      <q-btn
        v-if="!format && groups[0][0] !== 'upcoming' && next"
        class="q-mt-md"
        flat
        no-caps
        icon-right="arrow_forward"
        :label="$t('schedule.nextSeason', { season: seasonLabel(next) })"
        @click="$emit('select', next.key)"
      />
      <section v-for="([group, entries], index) in groups" :key="group">
        <div class="day-heading row items-center">
          <h2>{{ $t('schedule.' + group) }}</h2>
          <q-badge rounded>{{ entries.length }}</q-badge>
          <q-select
            v-if="index === 0"
            class="format-picker"
            dense
            dark
            standout
            emit-value
            map-options
            :options-dark="false"
            :options="formats"
            :model-value="format"
            :aria-label="$t('catalogue.format')"
            options-selected-class="text-secondary text-weight-bold"
            popup-content-class="bg-white text-black"
            @update:model-value="selectFormat"
          >
            <template #prepend><q-icon name="filter_list" /></template>
          </q-select>
        </div>
        <div class="schedule-grid">
          <router-link
            v-for="anime in entries"
            :key="anime.id"
            :to="{ name: 'anime', params: { id: anime.id } }"
            :title="$t('catalogue.details', { title: title(anime) })"
            class="airing-card"
          >
            <q-img
              class="poster"
              :src="anime.main_picture?.medium || '/chibi.png'"
              alt=""
              loading="lazy"
              spinner-color="white"
            >
              <template #error><q-icon name="live_tv" size="32px" /></template>
            </q-img>
            <div class="airing-info column no-wrap">
              <div class="season-date row items-center">
                <q-icon name="event" size="18px" />
                <time v-if="anime.start_date" :datetime="anime.start_date">{{
                  premiereDate(anime.start_date, language) || $t('catalogue.unconfirmed')
                }}</time>
                <span v-else>{{ $t('catalogue.unconfirmed') }}</span>
                <q-icon
                  v-if="anime.my_list_status?.status"
                  :name="statusIcons[anime.my_list_status.status]"
                  size="19px"
                  class="q-ml-auto"
                >
                  <q-tooltip>{{ $t('status.' + statusKey(anime.my_list_status.status)) }}</q-tooltip>
                </q-icon>
              </div>
              <strong class="airing-title ellipsis-3-lines">{{ title(anime) }}</strong>
              <div class="airing-episode row items-center no-wrap">
                <q-badge>{{ formatType(anime.media_type, $t) }}</q-badge>
                <span class="studio ellipsis">{{ anime.studios?.map((studio) => studio.name).join(', ') }}</span>
                <q-icon class="q-ml-auto" name="chevron_right" size="21px" />
              </div>
            </div>
          </router-link>
        </div>
      </section>
    </template>
  </div>
</template>

<script>
import { mapGetters, mapMutations, mapState } from 'vuex';
import { formatType, statusIcons, statusKey } from '@/model/catalogue';
import { premiereDate, seasonalGroups } from '@/model/seasons';
import { AuthenticationNeededException } from '@/utils/errors';

export default {
  props: {
    season: { type: Object, required: true },
    options: { type: Array, required: true },
  },
  emits: ['select'],
  data: () => ({ statusIcons, loading: false, failed: false, request: 0 }),
  computed: {
    ...mapState('store', ['api', 'seasons', 'language', 'now']),
    ...mapGetters('store', ['titleByAnimeId']),
    cached() {
      return this.seasons[this.season.key];
    },
    items() {
      return this.cached?.items || [];
    },
    next() {
      return this.options[this.options.findIndex((item) => item.key === this.season.key) + 1];
    },
    formats() {
      const types = [...new Set(this.items.map((item) => item.media_type).filter(Boolean))];
      return [
        { value: '', label: this.$t('schedule.formats') },
        ...types.map((value) => ({ value, label: formatType(value, this.$t) })),
      ];
    },
    format() {
      return this.formats.find((item) => item.value === this.$route.query.format)?.value || '';
    },
    groups() {
      return seasonalGroups(this.items, this.season, this.format);
    },
  },
  watch: {
    seasons: { immediate: true, handler: 'load' },
    now() {
      if (this.cached && this.now - this.cached.updatedAt >= 3600000 && !this.loading && !this.failed) this.load();
    },
  },
  beforeUnmount() {
    this.request++;
  },
  methods: {
    ...mapMutations('store', ['setSeason', 'setAuthNeeded']),
    formatType,
    statusKey,
    premiereDate,
    title(anime) {
      return this.titleByAnimeId(anime.id) || anime.title;
    },
    seasonLabel(season) {
      return this.$t('schedule.' + season.name) + ' ' + season.year;
    },
    selectFormat(format) {
      this.$router.replace({ query: { ...this.$route.query, format: format || undefined } });
    },
    async load() {
      if (this.cached && Date.now() - this.cached.updatedAt < 3600000) return;
      const request = ++this.request;
      this.loading = true;
      this.failed = false;
      try {
        const items = await this.api.seasonAnime(this.season);
        if (request === this.request) this.setSeason({ key: this.season.key, items });
      } catch (error) {
        if (request !== this.request) return;
        if (error instanceof AuthenticationNeededException) this.setAuthNeeded(true);
        this.failed = true;
      } finally {
        if (request === this.request) this.loading = false;
      }
    },
  },
};
</script>

<style lang="scss">
.anime-calendar .season-calendar {
  .season-picker {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    .q-btn__content {
      gap: 12px;
    }
  }
  .season-name {
    font-weight: 500;
  }
  .season-year {
    font-size: 0.875rem;
    opacity: 0.8;
  }
  .format-picker {
    margin-left: auto;
    min-width: min(100%, 220px);
  }
  .season-date {
    gap: 6px;
    color: #ffd3f5;
    > time,
    > span {
      font-size: 0.9rem;
      font-weight: 500;
    }
    time::first-letter {
      text-transform: uppercase;
    }
  }
  .studio {
    font-size: 0.85rem;
    margin-inline: 8px;
  }
  @media (max-width: 600px) {
    .season-picker .q-btn__content {
      flex-direction: column;
      gap: 4px;
      padding-block: 8px;
    }
    .season-name,
    .season-year {
      font-size: clamp(0.7rem, 3.35vw, 0.9rem);
    }
    .format-picker {
      order: -1;
      width: 100%;
      margin-bottom: 6px;
    }
  }
}
</style>
