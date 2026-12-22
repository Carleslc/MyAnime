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

    <season-calendar v-if="season" :key="season.key" :season="season" :options="seasons" @select="selectSeason" />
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
            :class="{ 'has-tracked': onlyMine && day.episodes.some((entry) => link(entry).status) }"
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
          <h2>{{ fullDate(selected.date) }}</h2>
          <q-badge rounded>{{ $t('schedule.count', episodes.length) }}</q-badge>
          <div v-if="userFetched" class="row items-center q-ml-auto">
            <q-spinner v-if="checkingLists" size="18px" />
            <q-toggle
              dark
              color="accent"
              :model-value="onlyMine"
              :label="$t('schedule.onlyMine')"
              @update:model-value="toggleMine"
            />
          </div>
        </div>
        <q-banner v-if="listsFailed && userFetched" dark rounded class="schedule-notice q-mb-md">
          {{ $t('schedule.listsFailed') }}
          <template #action>
            <q-btn flat no-caps icon="refresh" :label="$t('catalogue.retry')" @click="loadLists" />
          </template>
        </q-banner>
        <p v-if="!episodes.length && !(onlyMine && (checkingLists || listsFailed))" class="text-center q-my-xl">
          {{ $t(onlyMine ? 'schedule.emptyMine' : 'schedule.empty') }}
        </p>
        <div v-else class="schedule-grid">
          <router-link
            v-for="entry in episodes"
            :key="entry.key"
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
                  size="19px"
                  class="q-ml-auto"
                  role="img"
                  :aria-label="$t('status.' + statusKey(entry.status))"
                >
                  <q-tooltip>{{ $t('status.' + statusKey(entry.status)) }}</q-tooltip>
                </q-icon>
              </div>
              <strong class="airing-title ellipsis-3-lines">{{ entry.title }}</strong>
              <div class="airing-episode row items-center justify-between">
                <q-badge>{{ $t('catalogue.scheduled', { n: entry.episode }) }}</q-badge>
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
    listsFailed: false,
    listRequest: 0,
  }),
  computed: {
    ...mapState('store', ['language', 'now', 'airingAnimes', 'calendarFailed', 'animes']),
    ...mapState('store', ['api', 'userFetched', 'calendarLists']),
    ...mapGetters('store', ['titleByAnimeId']),
    clock() {
      return DateTime.fromMillis(this.now).setLocale(this.language);
    },
    seasons() {
      return upcomingSeasons(this.now);
    },
    season() {
      return this.seasons.find((item) => item.key === this.$route.query.season);
    },
    week() {
      return scheduleWeek(this.airingAnimes, this.clock.startOf('day'));
    },
    hasWeek() {
      return this.week.some((day) => day.episodes.length);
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
    link() {
      return scheduleLinks(this.calendarLists?.lists || this.animes, this.titleByAnimeId);
    },
    episodes() {
      return this.selected.episodes
        .map((entry) => ({
          ...entry,
          ...this.link(entry),
          key: JSON.stringify([entry.malId, entry.title, entry.episode]),
        }))
        .filter((entry) => !this.onlyMine || entry.status);
    },
  },
  watch: {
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
    this.listRequest++;
  },
  methods: {
    statusKey,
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
  .airing-time {
    gap: 2px 10px;
    time {
      font-size: 1.2rem;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    span {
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
  .airing-episode {
    margin-top: auto;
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
