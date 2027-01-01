<template>
  <section class="anime-calendar text-white" aria-labelledby="calendar-title">
    <header class="schedule-heading row items-center">
      <q-btn flat round icon="arrow_back" :aria-label="$t('catalogue.back')" @click="back" />
      <h1 id="calendar-title">{{ $t('animeCalendar') }}</h1>
      <q-tabs
        :model-value="season ? 'seasons' : 'week'"
        class="calendar-views"
        dense
        inline-label
        no-caps
        indicator-color="transparent"
        active-class="bg-secondary"
        @update:model-value="selectView"
      >
        <q-tab name="week" icon="date_range" :label="$t('schedule.week')" />
        <q-tab name="seasons" icon="auto_awesome" :label="$t('schedule.seasons')" />
      </q-tabs>
      <div v-if="!season" class="local-clock row items-center no-wrap">
        <q-icon name="schedule" size="19px" />
        {{ $t('catalogue.localTime') }}
        <time :datetime="clock.toISO()">{{ localTime(clock) }}</time>
      </div>
    </header>

    <season-calendar
      v-if="season"
      :key="season.key"
      :season="season"
      :options="seasons"
      :only-mine="onlyMine"
      @select="selectSeason"
    >
      <calendar-filters :only-mine="onlyMine" @toggle="toggleMine" />
    </season-calendar>
    <div v-else-if="loading && !hasWeek" class="text-center q-my-xl" role="status">
      <q-spinner-dots size="48px" />
    </div>
    <template v-else>
      <q-banner v-if="calendarFailed || !hasWeek" rounded dark class="schedule-notice q-mb-md" role="status">
        {{ $t(hasWeek ? 'schedule.cached' : 'schedule.failed') }}
        <template #action>
          <q-btn flat no-caps icon="refresh" :loading="loading" :label="$t('catalogue.retry')" @click="load" />
          <q-btn
            flat
            no-caps
            icon-right="open_in_new"
            :label="$t('schedule.external')"
            draggable="false"
            href="https://anichart.net/airing"
            target="_blank"
            rel="noopener"
          />
        </template>
      </q-banner>
      <template v-if="hasWeek">
        <div class="schedule-week" role="group" :aria-label="$t('animeCalendarDescription')">
          <q-btn
            v-for="(day, index) in week"
            :key="day.key"
            flat
            no-caps
            class="schedule-day"
            :class="{ 'has-tracked': onlyMine && day.episodes.length > 0 }"
            :aria-label="fullDate(day.date)"
            :aria-pressed="day.key === selected.key"
            @click="selectDay(day)"
          >
            <span class="column items-center">
              <span class="weekday">{{
                index === 0 ? $t('schedule.today') : day.date.toFormat('ccc').replace('.', '')
              }}</span>
              <strong>{{ day.date.day }}</strong>
            </span>
          </q-btn>
        </div>

        <div class="day-heading row items-center" aria-live="polite">
          <div class="first-group row items-center">
            <h2>{{ fullDate(selected.date) }}</h2>
            <q-badge rounded>{{ $t('schedule.count', episodes.length) }}</q-badge>
          </div>
          <calendar-filters :only-mine="onlyMine" :checking-lists="checkingLists" @toggle="toggleMine" />
        </div>
        <q-banner v-if="listsFailed && userFetched" dark rounded class="schedule-notice q-mb-md">
          {{ $t('schedule.listsFailed') }}
          <template #action>
            <q-btn flat no-caps icon="refresh" :label="$t('catalogue.retry')" @click="loadLists" />
          </template>
        </q-banner>
        <div v-if="checkingMetadata" class="text-center q-my-xl" role="status">
          <q-spinner-dots size="48px" />
        </div>
        <p v-else-if="!episodes.length && !(onlyMine && (checkingLists || listsFailed))" class="text-center q-my-xl">
          {{ $t(hasFilters ? 'schedule.noMatches' : onlyMine ? 'schedule.emptyMine' : 'schedule.empty') }}
        </p>
        <div v-else class="schedule-grid">
          <router-link
            v-for="entry in episodes"
            :key="entry.key"
            draggable="false"
            :to="entry.to"
            :title="$t(entry.to.name === 'anime' ? 'catalogue.details' : 'schedule.search', { title: entry.title })"
            class="airing-card"
          >
            <q-img v-if="entry.cover" :src="entry.cover" alt="" class="poster" spinner-color="white">
              <template #error><q-icon name="live_tv" size="32px" /></template>
            </q-img>
            <div v-else class="poster flex flex-center"><q-icon name="live_tv" size="32px" /></div>
            <div class="airing-info column no-wrap">
              <div class="airing-time row items-center">
                <time :datetime="entry.date">{{ localTime(entry.time) }}</time>
                <span v-if="entry.time <= clock" class="aired">{{ $t('schedule.aired') }}</span>
                <span v-else>{{ relativeTime(entry.time) }}</span>
                <q-icon
                  v-if="entry.status"
                  :name="statusIcons[entry.status]"
                  size="24px"
                  class="calendar-status"
                  role="img"
                  :aria-label="$t('status.' + statusKey(entry.status))"
                >
                  <q-tooltip>{{ $t('status.' + statusKey(entry.status)) }}</q-tooltip>
                </q-icon>
              </div>
              <strong class="airing-title ellipsis-3-lines">{{ entry.title }}</strong>
              <div class="airing-episode row items-center justify-between">
                <q-badge>{{ $t('catalogue.scheduled', { n: entry.episode }) }}</q-badge>
                <span
                  v-if="entry.platforms"
                  class="airing-platforms row no-wrap items-center"
                  role="img"
                  :aria-label="$t('schedule.platforms', { names: entry.platforms.map(({ name }) => name).join(', ') })"
                >
                  <platform-icon v-for="platform in entry.platforms.slice(0, 3)" :key="platform.name" :platform="platform" />
                  <template v-if="entry.platforms.length > 3">+{{ entry.platforms.length - 3 }}</template>
                </span>
                <q-icon :name="entry.to.name === 'anime' ? 'chevron_right' : 'search'" size="21px" />
              </div>
            </div>
          </router-link>
        </div>
      </template>
    </template>
  </section>
</template>

<script>
import { DateTime } from 'luxon';
import { mapActions, mapGetters, mapState } from 'vuex';
import { scheduleLinks, scheduleWeek } from '@/model/schedule';
import { statusIcons, statusKey } from '@/model/catalogue';
import { upcomingSeasons } from '@/model/seasons';
import SeasonCalendar from '@/components/SeasonCalendar.vue';

export default {
  components: { SeasonCalendar },
  data: () => ({
    loading: false,
    lastSeason: null,
    statusIcons,
    checkingLists: false,
    checkingMetadata: false,
    metadataRequest: 0,
    listsFailed: false,
    listRequest: 0,
  }),
  computed: {
    ...mapState('store', ['language', 'now', 'airingAnimes', 'calendarFailed', 'animes']),
    ...mapState('store', ['api', 'userFetched', 'calendarLists']),
    ...mapState('store', { seasonCache: 'seasons' }),
    ...mapGetters('store', ['titleByAnimeId', 'hasFilters', 'matchesFilters']),
    clock() {
      return DateTime.fromMillis(this.now).setLocale(this.language);
    },
    seasons() {
      return upcomingSeasons(this.now);
    },
    season() {
      return this.seasons.find((item) => item.key === this.$route.query.season);
    },
    rawWeek() {
      return scheduleWeek(this.airingAnimes, this.clock.startOf('day'));
    },
    hasWeek() {
      return this.rawWeek.some((day) => day.episodes.length);
    },
    week() {
      return this.rawWeek.map((day) => ({
        ...day,
        episodes: day.episodes
          .map((entry) => ({
            ...entry,
            ...this.link(entry),
            key: JSON.stringify([entry.malId, entry.title, entry.episode]),
          }))
          .filter((entry) => (!this.onlyMine || entry.status) && this.matchesFilters(entry)),
      }));
    },
    selected() {
      return this.week.find((day) => day.key === this.$route.query.day) || this.week[0];
    },
    onlyMine() {
      return this.userFetched && this.$route.query.mine === '1';
    },
    needsLists() {
      return (
        !this.season && this.userFetched && (!this.calendarLists || this.now - this.calendarLists.updatedAt >= 3600000)
      );
    },
    // A week can span two MAL seasons. Only fetch the extra metadata when filtering.
    metadataSeasons() {
      if (this.season || !this.hasFilters || !this.hasWeek) return [];
      const end = this.rawWeek.at(-1).date.endOf('day').toMillis();
      return this.seasons.slice(0, upcomingSeasons(end)[0].key === this.seasons[0].key ? 1 : 2);
    },
    missingMetadata() {
      return this.metadataSeasons
        .filter(({ key }) => !this.seasonCache[key] || this.now - this.seasonCache[key].updatedAt >= 3600000)
        .map(({ key }) => key)
        .join(',');
    },
    link() {
      const items = this.metadataSeasons.flatMap(({ key }) => this.seasonCache[key]?.items || []);
      return scheduleLinks(this.calendarLists?.lists || this.animes, this.titleByAnimeId, items);
    },
    episodes() {
      return this.selected.episodes;
    },
  },
  watch: {
    missingMetadata: { immediate: true, handler: 'loadMetadata' },
    needsLists: {
      immediate: true,
      handler(needed) {
        if (needed) this.loadLists();
        else {
          this.listRequest++;
          this.checkingLists = this.listsFailed = false;
        }
      },
    },
    season: {
      immediate: true,
      handler(value) {
        if (value) this.lastSeason = value.key;
        else if (!this.hasWeek || this.calendarFailed) this.load();
      },
    },
  },
  beforeUnmount() {
    this.metadataRequest++;
    this.listRequest++;
  },
  methods: {
    statusKey,
    async loadMetadata(keys) {
      const request = ++this.metadataRequest;
      this.checkingMetadata = Boolean(keys);
      if (!keys) return;
      const seasons = this.metadataSeasons.filter(({ key }) => keys.split(',').includes(key));
      const results = await Promise.allSettled(seasons.map((season) => this.api.seasonAnime(season)));
      if (request !== this.metadataRequest) return;
      // Use the AniList metadata already in the calendar if the MAL catalogue is offline.
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          this.$store.commit('store/setSeason', { key: seasons[index].key, items: result.value });
        }
      });
      this.checkingMetadata = false;
    },
    async loadLists() {
      const request = ++this.listRequest;
      this.checkingLists = true;
      this.listsFailed = false;
      try {
        const lists = await this.api.calendarLists();
        if (request === this.listRequest) this.$store.commit('store/setCalendarLists', lists);
      } catch {
        if (request === this.listRequest) this.listsFailed = true;
      } finally {
        if (request === this.listRequest) this.checkingLists = false;
      }
    },
    toggleMine(enabled) {
      this.$router.replace({ query: { ...this.$route.query, mine: enabled ? '1' : undefined } });
    },
    ...mapActions('store', ['fetchCalendar']),
    async load() {
      this.loading = true;
      try {
        await this.fetchCalendar();
      } finally {
        this.loading = false;
      }
    },
    selectDay(day) {
      const query = { ...this.$route.query, day: day === this.week[0] ? undefined : day.key };
      this.$router.replace({ name: 'calendar', query });
    },
    selectView(view) {
      const key = this.seasons.find((item) => item.key === this.lastSeason)?.key || this.seasons[0].key;
      this.selectSeason(view === 'seasons' ? key : undefined);
    },
    selectSeason(season) {
      const { day, mine } = this.$route.query;
      this.$router.replace({ name: 'calendar', query: { day, mine, season } });
    },
    back() {
      if (this.$router.options.history.state.back) this.$router.back();
      else this.$router.replace({ name: 'home' });
    },
    localTime(time) {
      return time.setLocale(this.language).toLocaleString(DateTime.TIME_SIMPLE);
    },
    relativeTime(time) {
      if (!time.hasSame(this.clock, 'day')) return time.toRelativeCalendar({ base: this.clock });
      return time.toRelative({ base: this.clock, style: 'short' });
    },
    fullDate(date) {
      return date.toLocaleString({ weekday: 'long', month: 'long', day: 'numeric' });
    },
  },
};
</script>

<style lang="scss">
.anime-calendar {
  max-width: 1280px;
  margin: 0 auto;
  padding-bottom: 56px;

  .schedule-heading {
    gap: 8px;
    margin-bottom: 18px;
    h1 {
      font-size: clamp(1.25rem, 3vw, 1.8rem);
      line-height: 1.2;
      letter-spacing: normal;
    }
  }
  .local-clock {
    margin-left: auto;
    font-size: 0.9rem;
    color: rgba(white, 0.78);
    gap: 6px;
    time {
      color: white;
      font-weight: 500;
    }
  }
  .calendar-views {
    margin-left: 18px;
    background: rgba(white, 0.1);
    border-radius: 10px;
    .q-tab {
      min-height: 42px;
      padding: 0 16px;
    }
    .q-tab__icon {
      font-size: 19px;
    }
  }
  .schedule-week {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    background: rgba(white, 0.1);
    border-radius: 14px;
    padding: 5px;
  }
  .schedule-day {
    border-radius: 10px;
    min-width: 0;
    padding: 0;
    min-height: 72px;
    line-height: 1.25;
    .weekday {
      font-size: 0.875rem;
      text-transform: capitalize;
    }
    strong {
      font-size: 1.4rem;
      margin-top: 3px;
    }
    &[aria-pressed='true'] {
      background: white;
      color: $secondary;
      box-shadow: 0 2px 6px rgba(black, 0.12);
    }
    &.has-tracked {
      box-shadow: inset 0 -4px $accent;
    }
  }
  .first-group {
    gap: 8px;
  }
  .day-heading {
    margin: 24px 0 16px;
    gap: 8px 12px;
    h2 {
      font-weight: 500;
      font-size: 1.25rem;
      line-height: 1.3;
      margin: 0;
      &::first-letter {
        text-transform: uppercase;
      }
    }
    .q-badge {
      background: rgba(white, 0.16);
      padding: 5px 10px;
    }
  }
  .schedule-notice {
    background: rgba($primary, 0.68);
  }
  .schedule-grid {
    display: grid;
    gap: 16px;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  }
  .airing-card {
    display: flex;
    min-width: 0;
    border-radius: 12px;
    overflow: hidden;
    background: rgba(#180e37, 0.55);
    text-decoration: none;
    color: white;
    transition: background-color 180ms ease;
    &:focus-visible,
    &:hover {
      background: $primary;
      outline: 2px solid rgba(white, 0.8);
    }
  }
  .poster {
    flex: 0 0 min(31%, 108px);
    min-height: 150px;
    background: rgba(white, 0.1);
  }
  .airing-info {
    min-width: 0;
    flex: 1;
    padding: 14px 16px;
    gap: 10px;
  }
  .airing-time,
  .season-date {
    position: relative;
    &:has(.calendar-status) {
      padding-right: 30px;
      min-height: 24px;
    }
    .calendar-status {
      position: absolute;
      right: 0;
      top: 0;
    }
  }
  .airing-time {
    gap: 2px 10px;
    time {
      font-size: 1.2rem;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    > span {
      font-size: 0.85rem;
      color: #ffc9f3;
    }
    .aired {
      color: rgba(white, 0.65);
    }
  }
  .airing-title {
    line-height: 1.3;
    overflow-wrap: anywhere;
    font-weight: 500;
    font-size: 1.05rem;
  }
  .airing-platforms {
    gap: 4px;
    margin-left: auto;
    font-size: 0.8rem;
  }
  .airing-episode {
    margin-top: auto;
    gap: 6px;
    color: rgba(white, 0.75);
    .q-badge {
      border-radius: 6px;
      padding: 5px 8px;
      font-size: 0.82rem;
      background: rgba(white, 0.15);
    }
  }

  @media (max-width: 810px) {
    .calendar-views {
      margin: 4px 0 0;
      width: 100%;
      order: 1;
      .q-tab {
        padding: 0 6px;
      }
    }
  }
  @media (max-width: 540px) {
    .schedule-heading {
      margin-bottom: 12px;
    }
    .local-clock {
      width: 100%;
      padding-left: 8px;
    }
    .schedule-week {
      padding: 3px;
    }
    .schedule-day {
      min-height: 58px;
      .weekday {
        font-size: clamp(0.65rem, 3.2vw, 0.85rem);
      }
      strong {
        font-size: 1.125rem;
      }
    }
    .day-heading {
      margin: 18px 0 12px;
      h2 {
        font-size: 1.05rem;
      }
    }
    .schedule-grid {
      gap: 12px;
    }
    .airing-info {
      padding: 12px;
      gap: 6px;
    }
    .poster {
      min-height: 136px;
    }
  }
}
</style>
