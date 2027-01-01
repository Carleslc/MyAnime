<template>
  <q-card
    v-if="display"
    v-ripple
    class="anime-episode"
    :class="{ small: isSmallElement, 'on-hover': $q.platform.is.desktop }"
  >
    <q-resize-observer debounce="200" @resize="handleResize" />
    <dynamic-button :href="episodeUrl" :open="open" :aria="aria" class="episode-cover full-height">
      <q-img :src="anime.cover" :alt="title" :ratio="0.7" spinner-color="primary" class="full-height" />
      <div class="relative-position hoverable overlay column no-wrap justify-center">
        <q-btn
          ref="fabSettings"
          fab-mini
          icon="settings"
          color="white"
          text-color="primary"
          class="absolute-top-left q-ma-sm"
          tabindex="0"
          :aria-label="$t('settings')"
          @click.prevent.stop="preventFocus('fabSettings')"
        >
          <q-tooltip
            transition-show="fade"
            transition-hide="fade"
            anchor="center right"
            self="center left"
            :offset="[10, 10]"
            :class="['text-primary', 'bg-white']"
          >
            {{ $t('settings') }}
          </q-tooltip>
          <q-menu :offset="[0, 5]">
            <anime-settings :anime="anime" />
          </q-menu>
        </q-btn>
        <q-btn
          ref="fabNext"
          :fab="!isSmallElement"
          :fab-mini="isSmallElement"
          :text-color="anime.isLastEpisode ? 'positive' : 'accent'"
          :icon="anime.isLastEpisode ? 'library_add_check' : 'queue_play_next'"
          :loading="updating"
          color="white"
          class="absolute-top-right q-ma-sm"
          tabindex="0"
          :aria-label="nextLabel"
          @click.prevent.stop="nextEpisode"
        >
          <q-badge v-if="!anime.isLastEpisode" color="secondary" floating>{{ anime.nextEpisode }}</q-badge>
          <q-tooltip
            transition-show="fade"
            transition-hide="fade"
            anchor="bottom left"
            self="top middle"
            :offset="[10, 8]"
            :class="[anime.isLastEpisode ? 'text-positive' : 'text-secondary', 'bg-white']"
            >{{ nextLabel }}
          </q-tooltip>
        </q-btn>
        <h1 class="col-auto full-width q-px-xs q-mt-auto">{{ title }}</h1>
        <div :class="`column full-width q-pa-${isSmallElement ? 'xs' : 'sm'} q-mt-auto`">
          <div
            v-if="formattedAiringDate"
            class="row justify-center full-width"
            :class="`q-mb-${isSmallElement ? 'sm' : 'md'}`"
          >
            <h2 class="full-width fit-text">
              <span v-if="releaseLabel" class="block text-caption">
                {{ releaseLabel }}
              </span>
              <q-icon name="schedule" class="q-mr-xs" /> {{ formattedAiringDate }}
            </h2>
          </div>
          <q-chip
            :size="isSmallElement ? 'sm' : 'md'"
            :text-color="anime.isLastEpisode ? 'positive' : 'secondary'"
            class="col-auto bg-white overflow-hidden"
            :class="{ 'q-pb-xs': anime.totalEpisodes, 'q-pa-none': isSmallElement, 'q-pa-xs': !isSmallElement }"
          >
            <div class="row justify-center full-width">
              {{ $t('episode') }} {{ anime.nextEpisode }}
              <span v-if="anime.totalEpisodes && !isSmallElement" class="q-pl-xs">/ {{ anime.totalEpisodes }}</span>
            </div>
            <q-linear-progress
              v-if="anime.totalEpisodes"
              :value="anime.progress"
              :color="anime.isLastEpisode ? 'positive' : 'secondary'"
              class="absolute-bottom"
            />
          </q-chip>
        </div>
      </div>
    </dynamic-button>
    <q-btn
      round
      dense
      unelevated
      icon="info_outline"
      class="episode-info hoverable"
      color="white"
      text-color="primary"
      :aria-label="$t('catalogue.details', { title })"
      draggable="false"
      :to="Number.isInteger(anime.id) ? { name: 'anime', params: { id: anime.id } } : undefined"
      :href="Number.isInteger(anime.id) ? undefined : api.animeUrl(anime)"
      :target="Number.isInteger(anime.id) ? undefined : '_blank'"
    >
      <q-tooltip
        transition-show="fade"
        transition-hide="fade"
        anchor="center right"
        self="center left"
        :offset="[10, 10]"
        class="text-primary bg-white"
      >
        {{ $t('catalogue.viewDetails') }}
      </q-tooltip>
    </q-btn>
  </q-card>
</template>

<script>
import { DateTime } from 'luxon';
import { listNotification, statusNotification } from '@/model/catalogue';
import { findAiring } from '@/model/airing';
import { mapGetters, mapState, mapActions } from 'vuex';
import { notifyError } from 'src/utils/errors';

export default {
  props: {
    anime: {
      type: Object,
      required: true,
    },
  },
  data() {
    return {
      width: 0,
      updating: false,
    };
  },
  computed: {
    ...mapGetters('store', ['providerByAnimeTitle', 'titleByAnimeId', 'matchesFilters']),
    ...mapState('store', ['api', 'signedIn', 'airingStatusFilter', 'calendar', 'now', 'language']),
    selectedProvider() {
      return this.providerByAnimeTitle(this.title);
    },
    provider() {
      return this.selectedProvider.value;
    },
    title() {
      return this.titleByAnimeId(this.anime.id) || this.anime.title;
    },
    nextLabel() {
      return this.$t(this.anime.isLastEpisode ? 'complete' : 'nextEpisode');
    },
    aria() {
      return `${this.title} ${this.$t('episode')} ${this.anime.nextEpisode}`;
    },
    display() {
      return (
        !this.anime.isCompleted &&
        this.matchesFilters(this.anime) &&
        this.airingStatusFilter.includes(this.nextEpisodeIsAired ? 'already-aired' : 'not-yet-aired')
      );
    },
    nextEpisodeAiringDate() {
      return findAiring(this.anime, this.calendar, this.provider, this.title);
    },
    releaseLabel() {
      if (this.nextEpisodeAiringDate?.subtitled) return this.$t('catalogue.subtitled');
      if (!this.provider.offset || this.nextEpisodeAiringDate?.precision !== 'time') return null;
      return this.$t('catalogue.providerEstimate', { provider: this.selectedProvider.label });
    },
    nextEpisodeIsAired() {
      const airing = this.nextEpisodeAiringDate;
      return (
        this.anime.airingStatus === 'finished airing' ||
        airing?.aired ||
        (airing?.date ? airing.date.toMillis() <= this.now : this.anime.nextEpisode === 1 && this.anime.isAired)
      );
    },
    formattedAiringDate() {
      if (this.nextEpisodeIsAired) return null;
      if (!this.nextEpisodeAiringDate) return this.$t('catalogue.unconfirmed');

      const { date, precision } = this.nextEpisodeAiringDate;
      const local = date.setLocale(this.language);
      if (precision === 'time') {
        const today = local.hasSame(DateTime.fromMillis(this.now), 'day');
        return local.toLocaleString(today ? DateTime.TIME_24_SIMPLE : DateTime.DATETIME_MED_WITH_WEEKDAY);
      }
      if (precision === 'day') return local.toLocaleString(DateTime.DATE_MED);
      if (precision === 'month') return local.toLocaleString({ month: 'long', year: 'numeric' });
      return local.toLocaleString({ year: 'numeric' });
    },
    params() {
      return {
        anime: this.anime,
        title: this.title,
        episode: this.anime.nextEpisode,
      };
    },
    episodeUrl() {
      return this.provider.episodeUrl(this.params);
    },
    open() {
      if (this.provider.open) {
        return async () => {
          try {
            await this.provider.open(this.params);
          } catch (e) {
            notifyError(e);
          }
        };
      }
      return null;
    },
    isSmallElement() {
      return this.width < 185;
    },
  },
  mounted() {
    this.width = this.$el.offsetWidth || 0;
  },
  methods: {
    ...mapActions('store', ['updateEpisode']),
    handleResize(size) {
      // avoid unnecessary updates
      if (size.width !== this.width) {
        this.width = size.width;
      }
    },
    nextEpisode() {
      if (!this.signedIn) {
        this.$store.commit('store/setAuthNeeded', true);
        return;
      }
      this.updating = true;

      const completed = this.anime.isLastEpisode;
      const status = this.anime.status;

      const t = this.$t;

      this.updateEpisode(this.anime)
        .then(({ ok } = {}) => {
          if (ok) {
            const message = t(completed ? 'completed' : 'updated', {
              title: this.title,
              episode: this.anime.lastWatchedEpisode,
            });
            this.$q.notify(listNotification(message, completed ? 'completed' : null));
            if (!completed && status !== 'watching') {
              this.$q.notify(statusNotification(t, this.title, 'watching'));
            }
          }
        })
        .finally(() => {
          this.updating = false;
        });

      this.preventFocus('fabNext');
    },
    preventFocus(ref) {
      // prevent focus state
      this.$refs[ref].$el.focus();
      this.$refs[ref].$el.blur();
    },
  },
};
</script>

<style scoped>
/* Let long titles and airing dates determine the minimum height of the cover. */
.episode-cover {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  text-decoration: none;
}

.episode-cover > * {
  grid-area: 1 / 1;
}

.overlay {
  padding-top: 100px;
}

/* Keep the button as the pointer target when crossing its icon. */
.q-btn :deep(.q-btn__content) {
  pointer-events: none;
}

.episode-info {
  position: absolute;
  top: 56px;
  left: 8px;
}
</style>
