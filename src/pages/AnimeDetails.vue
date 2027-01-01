<template>
  <div class="anime-details">
    <q-btn flat icon="arrow_back" :label="$t('catalogue.back')" class="details-back q-mb-sm" @click="back" />
    <div v-if="loading" class="text-center"><q-spinner-dots color="white" size="52px" /></div>
    <div v-else-if="!anime" class="text-center text-white">
      <p class="text-center">{{ $t('catalogue.failed') }}</p>
      <q-btn outline :label="$t('catalogue.retry')" @click="load" />
    </div>
    <q-card v-else dark flat class="detail-body">
      <aside :class="{ 'can-watch': canWatch }">
        <q-img
          :src="anime.main_picture?.large || anime.main_picture?.medium || '/chibi.png'"
          :alt="title"
          :ratio="0.7"
        />
        <tooltip-button
          v-if="canWatch"
          class="play-episode full-width"
          :tooltip="provider.label"
          text-color="primary"
          unelevated
          icon="play_arrow"
          :aria-label="`${$t('catalogue.play', { n: nextEpisode })} (${provider.label})`"
          @click="play"
        >
          <span>{{ $t('catalogue.play', { n: nextEpisode }) }}</span>
          <img draggable="false" :src="provider.value.icon" alt="" width="22" height="22" />
        </tooltip-button>
        <div v-if="platforms.length" class="platforms" role="group" aria-labelledby="platforms-title">
          <div id="platforms-title">{{ $t('catalogue.platforms') }}</div>
          <div class="row">
            <q-btn
              v-for="platform in platforms"
              :key="platform.name"
              flat
              no-caps
              draggable="false"
              :href="platform.url"
              target="_blank"
              rel="noopener"
            >
              <platform-icon :platform="platform" />
              <span>{{ platform.name }}</span>
            </q-btn>
          </div>
          <div class="text-caption muted">{{ $t('catalogue.platformsRegion') }}</div>
        </div>
        <q-btn
          flat
          class="full-width q-mt-xs"
          color="white"
          no-caps
          icon-right="open_in_new"
          draggable="false"
          :href="api.animeUrl(anime)"
          target="_blank"
          rel="noopener"
          label="MyAnimeList"
        />
      </aside>

      <article>
        <div class="row items-center q-gutter-x-sm">
          <strong v-if="anime.mean" class="row items-center">
            <q-icon name="star" color="amber" class="q-mr-xs" /> {{ anime.mean }} / 10
          </strong>
          <span v-if="anime.rank" class="text-caption">#{{ anime.rank }} MAL</span>
          <span v-if="anime.status">{{ $t('catalogue.' + anime.status) }}</span>
        </div>
        <h1>{{ title }}</h1>
        <p v-if="aliases" class="muted">{{ aliases }}</p>
        <div class="q-mb-md row q-gutter-xs">
          <q-badge v-for="genre in anime.genres" :key="genre.id" class="genre-badge q-pa-sm">
            {{ genreName(genre.name) }}
          </q-badge>
        </div>
        <dl>
          <div v-for="(value, key) in facts" :key="key">
            <dt>{{ $t('catalogue.' + key) }}</dt>
            <dd>{{ value }}</dd>
          </div>
        </dl>

        <q-banner v-if="showSchedule" rounded class="next-airing" aria-live="polite">
          <template #avatar><q-icon name="event" size="26px" /></template>
          <div class="airing-info row items-center justify-between">
            <div>
              <div class="airing-heading row items-center">
                <strong>{{ $t(broadcastHeading) }}</strong>
                <q-badge v-if="!premiere && broadcast?.number" rounded>
                  {{ $t('catalogue.scheduled', { n: broadcast.number }) }}
                </q-badge>
              </div>
              <time v-if="broadcast" :datetime="broadcastDatetime">{{ broadcastDate }}</time>
              <q-spinner-dots v-else-if="checkingCalendar" />
              <div v-else>{{ $t('catalogue.unconfirmed') }}</div>
              <div v-if="broadcast?.estimated" class="text-caption muted">{{ $t('catalogue.estimate') }}</div>
            </div>
            <div v-if="broadcastTime" class="airing-clock">
              <time :datetime="broadcastDatetime">{{ broadcastTime }}</time>
              <span class="text-caption muted">{{ $t('catalogue.localTime') }}</span>
            </div>
          </div>
        </q-banner>
        <section class="list-editor">
          <h2 class="row items-center">
            <q-icon name="playlist_add_check" size="26px" class="q-mr-sm" />
            {{ $t('catalogue.myList') }}
            <q-spinner v-if="editor?.saving || editor?.removing" class="q-ml-sm" size="18px" :aria-label="$t('catalogue.saving')" />
          </h2>
          <template v-if="editor">
            <p v-if="!current.status">{{ $t('catalogue.unlisted') }}</p>
            <q-form :aria-busy="editor.saving || editor.removing" @submit="editor.flush">
              <q-select
                dark
                standout="bg-secondary text-white"
                :dense="$q.screen.width <= 850"
                emit-value
                map-options
                :disable="editor.removing"
                :model-value="editor.status"
                :options="options"
                :options-dark="false"
                options-selected-class="text-secondary text-weight-bold"
                popup-content-class="bg-white text-black"
                :label="$t('catalogue.status')"
                @update:model-value="selectStatus"
              >
                <template #selected-item="{ opt }">
                  <span class="row items-center no-wrap">
                    <q-icon :name="opt.icon" size="20px" class="q-mr-sm" />
                    {{ opt.label }}
                  </span>
                </template>
                <template #option="{ itemProps, opt }">
                  <q-item v-bind="itemProps" :class="{ 'text-negative': opt.value === 'remove' }">
                    <q-item-section avatar>
                      <q-icon :name="opt.icon" />
                    </q-item-section>
                    <q-item-section>{{ opt.label }}</q-item-section>
                  </q-item>
                </template>
              </q-select>
              <q-input
                dark
                class="episode-count"
                standout="bg-secondary text-white"
                type="number"
                inputmode="numeric"
                :model-value="editor.episodes"
                min="0"
                :max="anime.num_episodes || undefined"
                :suffix="anime.num_episodes ? '/ ' + anime.num_episodes : undefined"
                :label="$t('catalogue.watched')"
                :disable="editor.removing || !editor.status || editor.completedWithTotal"
                @update:model-value="editor.changeEpisodes"
                @blur="editor.flush"
                @keydown.enter.prevent="editor.flush"
                @keydown.down.stop
              >
                <template #append>
                  <div class="episode-steps column no-wrap" @mousedown.prevent>
                    <q-btn
                      flat dense type="button" icon="arrow_drop_up"
                      :aria-label="$t('catalogue.increase')"
                      :disable="editor.removing || !editor.status || editor.completedWithTotal || (!!anime.num_episodes && editor.episodes >= anime.num_episodes)"
                      @click.stop="editor.stepEpisodes(1)"
                    />
                    <q-btn
                      flat dense type="button" icon="arrow_drop_down"
                      :aria-label="$t('catalogue.decrease')"
                      :disable="editor.removing || !editor.status || editor.completedWithTotal || !(editor.episodes > 0)"
                      @click.stop="editor.stepEpisodes(-1)"
                    />
                  </div>
                </template>
              </q-input>
            </q-form>
            <q-dialog v-model="confirmingRemoval" aria-labelledby="remove-title" aria-describedby="remove-description">
              <q-card style="width: 440px; max-width: 100%">
                <q-card-section>
                  <h2 id="remove-title" class="text-h6 q-ma-none text-primary">{{ $t('catalogue.remove') }}</h2>
                  <p id="remove-description" class="q-mt-sm q-mb-none text-left">
                    {{ $t('catalogue.confirmRemoval', { title }) }}
                  </p>
                </q-card-section>
                <q-card-actions align="right" class="q-pa-md q-pt-none">
                  <q-btn v-close-popup autofocus flat color="secondary" :label="$t('cancel')" />
                  <q-btn v-close-popup unelevated color="negative" :label="$t('catalogue.remove')" @click="remove" />
                </q-card-actions>
              </q-card>
            </q-dialog>
            <div v-if="editor.status && !editor.valid" class="text-amber-3 q-mt-sm" role="alert">
              {{ $t('catalogue.invalid') }}
            </div>
            <div v-if="current.start_date || current.finish_date" class="q-mt-md">
              <div v-if="current.start_date">{{ $t('watchStartDate', { date: date(current.start_date) }) }}</div>
              <div v-if="current.finish_date">{{ $t('watchFinishDate', { date: date(current.finish_date) }) }}</div>
            </div>
          </template>
          <q-btn
            v-else
            text-color="primary"
            unelevated
            :disable="isLoading"
            :label="$t('catalogue.signIn')"
            @click="setAuthNeeded(true)"
          />
        </section>

        <anime-synopsis
          v-if="anime.synopsis"
          :key="anime.id + '-' + language"
          :text="anime.synopsis"
          :titles="titleVariants(anime)"
          :language="language"
        />
        <section v-if="relations.length" class="related">
          <div class="row items-center justify-between">
            <h2>{{ $t('catalogue.related') }}</h2>
            <q-btn
              flat
              no-caps
              icon="format_list_numbered"
              icon-right="open_in_new"
              draggable="false"
              :href="watchOrderUrl(anime)"
              target="_blank"
              rel="noopener"
              :label="$t('catalogue.watchOrder')"
            />
          </div>
          <div class="related-list">
            <router-link
              v-for="{ node, relation_type } in visibleRelations"
              :key="node.id"
              draggable="false"
              :to="{ name: 'anime', params: { id: node.id } }"
              class="related-anime row no-wrap items-center"
            >
              <q-img :src="node.main_picture?.medium || '/chibi.png'" width="64px" height="90px" alt="" />
              <div class="col q-px-sm">
                <div class="text-caption">{{ $t('catalogue.' + relation_type) }}</div>
                <strong>{{ titleByAnimeId(node.id) || node.title }}</strong>
                <div class="muted">{{ relationInfo(node) }}</div>
              </div>
            </router-link>
          </div>
          <q-btn
            v-if="visibleRelations.length < relations.length"
            flat
            no-caps
            class="full-width q-mt-sm"
            icon="expand_more"
            :label="$t('catalogue.showAll', { n: relations.length })"
            @click="allRelations = true"
          />
        </section>
      </article>
    </q-card>
  </div>
</template>

<script>
import TooltipButton from '@/components/TooltipButton.vue';
import AniList from '@/api/AniList';
import { streamingPlatforms } from '../../backend/platforms.mjs';
import { mapState, mapGetters, mapActions, mapMutations } from 'vuex';
import { nextBroadcast } from '@/model/airing';
import { DateTime } from 'luxon';
import { openURL } from 'quasar';
import { animeFacts, formatDate, formatType, isSingleRelease, listNotification, listStatuses, relatedAnime, statusIcons, statusKey, statusNotification, watchOrderUrl } from '@/model/catalogue';
import { genreKeys } from '@/model/filters';
import { titleVariants } from '@/model/synopsis';
import { createListEditor } from '@/model/listEditor';
import { AuthenticationNeededException, notifyError } from '@/utils/errors';

export default {
  components: { TooltipButton },
  data: () => ({
    anime: null,
    request: 0,
    loading: false,
    editor: null,
    confirmingRemoval: false,
    checkingCalendar: false,
    allRelations: false,
    platforms: [],
  }),
  computed: {
    ...mapState('store', ['api', 'username', 'userFetched', 'language', 'calendar', 'now', 'showRx']),
    ...mapGetters('store', ['titleByAnimeId', 'providerByAnimeTitle', 'isLoading']),
    id() {
      return this.$route.params.id;
    },
    title() {
      return this.titleByAnimeId(this.anime.id) || this.anime.title;
    },
    relations() {
      return relatedAnime(this.anime, this.showRx);
    },
    visibleRelations() {
      return this.allRelations ? this.relations : this.relations.slice(0, 6);
    },
    aliases() {
      const alt = this.anime.alternative_titles;
      const names = [this.anime.title, alt?.en, alt?.ja];
      const seen = new Set([this.title.toLowerCase()]);
      return names
        .filter((name) => {
          if (!name || seen.has(name.toLowerCase())) return false;
          seen.add(name.toLowerCase());
          return true;
        })
        .join(' · ');
    },
    current() {
      return this.anime.my_list_status || {};
    },
    nextEpisode() {
      return (this.current.num_episodes_watched || 0) + 1;
    },
    premiere() {
      return this.anime.status === 'not_yet_aired';
    },
    broadcastHeading() {
      if (!this.premiere) return 'catalogue.upcoming';
      return isSingleRelease(this.anime) ? 'catalogue.release' : 'catalogue.premiere';
    },
    showSchedule() {
      return this.premiere || this.anime.status === 'currently_airing';
    },
    broadcast() {
      return nextBroadcast(this.anime, this.calendar, this.title, this.now);
    },
    broadcastDatetime() {
      const { date, precision } = this.broadcast;
      if (precision === 'time') return date.toISO();
      return date.toISODate().slice(0, { year: 4, month: 7, day: 10 }[precision]);
    },
    broadcastDate() {
      const formats = {
        time: DateTime.DATE_HUGE,
        day: DateTime.DATE_HUGE,
        month: { month: 'long', year: 'numeric' },
        year: { year: 'numeric' },
      };
      return this.broadcast.date.setLocale(this.language).toLocaleString(formats[this.broadcast.precision]);
    },
    broadcastTime() {
      if (this.broadcast?.precision !== 'time') return '';
      return this.broadcast.date.setLocale(this.language).toLocaleString(DateTime.TIME_SIMPLE);
    },
    canWatch() {
      return (
        this.anime.status !== 'not_yet_aired' &&
        this.current.status !== 'completed' &&
        (!this.anime.num_episodes || this.nextEpisode <= this.anime.num_episodes)
      );
    },
    provider() {
      return this.providerByAnimeTitle(this.title);
    },
    options() {
      const options = listStatuses.map((value) => ({
        value,
        label: this.$t('status.' + statusKey(value)),
        icon: statusIcons[value],
      }));
      if (this.current.status) {
        options.push({ value: 'remove', label: this.$t('catalogue.remove'), icon: 'playlist_remove' });
      }
      return options;
    },
    facts() {
      return animeFacts(this.anime, this.$t, this.language);
    },
  },
  watch: {
    id: { handler: 'load', immediate: true },
    userFetched: 'load',
    username: 'load',
  },
  async beforeRouteLeave() {
    await this.editor?.flush();
  },
  async beforeRouteUpdate() {
    await this.editor?.flush();
  },
  beforeUnmount() {
    this.editor?.dispose();
    this.request++;
  },
  methods: {
    titleVariants,
    watchOrderUrl,
    ...mapActions('store', ['saveListStatus', 'removeFromList', 'fetchCalendar']),
    ...mapMutations('store', ['setAuthNeeded']),
    selectStatus(status) {
      if (status === 'remove') this.confirmingRemoval = true;
      else this.editor.changeStatus(status);
    },
    async remove() {
      if (await this.editor.remove(this.removeFromList)) {
        this.$q.notify(listNotification(this.$t('catalogue.removed', { title: this.title })));
      }
    },
    back() {
      if (this.$router.options.history.state.back) this.$router.back();
      else this.$router.replace({ name: 'home' });
    },
    genreName(name) {
      const key = genreKeys.get(name.toLowerCase());
      return key ? this.$t('genres.' + key) : name;
    },
    relationInfo({ media_type, start_date }) {
      return [formatType(media_type, this.$t), start_date?.slice(0, 4)].filter(Boolean).join(' · ');
    },
    date(value) {
      return formatDate(value, this.language);
    },
    async load() {
      if (!this.id) return;
      const request = ++this.request;
      this.loading = true;
      this.confirmingRemoval = false;
      this.allRelations = false;
      this.platforms = [];
      this.anime = null;
      this.editor?.dispose();
      this.editor = null;
      try {
        const anime = await this.api.animeDetails(this.id);
        if (request !== this.request) return;
        this.anime = anime;
        AniList.getMedia(anime.id).then((media) => {
          if (request === this.request) this.platforms = streamingPlatforms(media?.externalLinks);
        });
        if (this.showSchedule && !Object.keys(this.calendar).length && !this.checkingCalendar) {
          this.checkingCalendar = true;
          this.fetchCalendar().finally(() => {
            this.checkingCalendar = false;
          });
        }
        if (this.userFetched) {
          this.editor = createListEditor(this.anime, this.saveListStatus, (status, episode) => {
            this.$q.notify(
              status
                ? statusNotification(this.$t, this.title, status)
                : listNotification(this.$t('updated', { title: this.title, episode })),
            );
          });
        }
      } catch (error) {
        if (request === this.request && error instanceof AuthenticationNeededException) this.setAuthNeeded(true);
      } finally {
        if (request === this.request) this.loading = false;
      }
    },
    async play() {
      const { value } = this.provider;
      const args = {
        title: this.title,
        episode: this.nextEpisode,
        anime: {
          id: this.anime.id,
          title: this.anime.title,
          hasManyEpisodes: this.anime.media_type === 'tv' || this.anime.num_episodes > 1,
        },
      };
      try {
        if (value.open) await value.open(args);
        else openURL(value.episodeUrl(args));
      } catch (error) {
        notifyError(error);
      }
    },
  },
};
</script>

<style lang="scss">
.anime-details {
  max-width: 1040px;
  margin: 0 auto 60px;
  color: white;

  .details-back {
    border-radius: 8px;
  }
  .muted,
  dt {
    color: rgba(white, 0.76);
  }
  .genre-badge {
    background: rgba(white, 0.13);
  }
  .q-btn {
    min-height: 42px;
  }
  .q-btn--unelevated {
    background: rgba(white, 0.9);
    border-radius: 6px;
  }
  .detail-body {
    background: rgba(#211339, 0.68);
    border: 1px solid rgba(white, 0.16);
    display: grid;
    grid-template-columns: minmax(180px, 28%) minmax(0, 1fr);
    gap: 32px;
    padding: 32px;
    border-radius: 16px;
    overflow-wrap: anywhere;
  }

  aside .q-img {
    box-shadow: $shadow-5;
    border-radius: 10px;
  }
  aside .tooltip-button {
    margin-top: 16px;
  }
  .platforms {
    margin-top: 16px;
    .row {
      gap: 6px;
      margin: 6px 0 4px;
    }
    .q-btn {
      padding: 4px 10px 4px 8px;
      border-radius: 8px;
      background: rgba(white, 0.1);
    }
    .q-btn__content {
      gap: 8px;
    }
  }
  .play-episode {
    padding-inline: 12px;
    .q-btn__content {
      flex-wrap: nowrap;
      gap: 8px;
    }
    .q-icon {
      margin: 0 0 0 auto;
    }
    span {
      font-size: inherit;
    }
    img {
      flex: none;
      margin-left: auto;
      border-radius: 4px;
      object-fit: contain;
    }
  }
  h1 {
    font-size: clamp(1.75rem, 3vw, 2.5rem);
    line-height: 1.15;
    margin: 12px 0;
    overflow-wrap: anywhere;
  }
  h2 {
    font-size: 1.25rem;
    line-height: 1.4;
    margin: 18px 0 8px;
  }
  p {
    text-align: start;
  }
  dl {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 24px;
  }
  dt {
    font-size: 0.85rem;
  }
  dd {
    margin: 0;
    font-weight: 500;
  }
  .next-airing {
    background: rgba($accent, 0.17);
    padding-block: 14px;
    border-radius: 8px;
    .q-banner__avatar {
      align-self: center;
      color: #ffb6ed;
    }
    .airing-info {
      gap: 8px 16px;
    }
    .airing-heading {
      gap: 4px 10px;
      margin-bottom: 4px;
    }
    .q-badge {
      padding: 4px 10px;
      background: rgba(white, 0.16);
    }
    .airing-clock {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      time {
        font-size: 1.4rem;
        font-weight: 600;
        line-height: 1.2;
      }
    }
  }
  .list-editor {
    background: rgba(white, 0.09);
    border-radius: 12px;
    padding: 16px;
    margin: 22px 0;
    h2 {
      margin-top: 0;
    }
    form {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
  }
  .episode-count {
    input[type='number'] {
      appearance: textfield;
      &::-webkit-inner-spin-button, &::-webkit-outer-spin-button {
        appearance: none;
        margin: 0;
      }
    }
    .q-field__control {
      padding-right: 0;
    }
    .episode-steps {
      border-left: 1px solid rgba(white, 0.18);
      .q-btn {
        min-height: 28px;
        height: 28px;
        width: 44px;
        padding: 0;
      }
      .q-icon {
        font-size: 26px;
      }
    }
  }
  .related {
    margin-top: 20px;
    h2 {
      margin: 0;
    }
  }
  .related-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 255px), 1fr));
    gap: 12px;
    margin-top: 8px;
  }
  .related-anime {
    background: rgba(white, 0.1);
    color: white;
    text-decoration: none;
    border-radius: 10px;
    overflow: hidden;
    overflow-wrap: anywhere;
    line-height: 1.3;
    &:hover, &:focus-visible {
      background: rgba(white, 0.2);
    }
    .text-caption {
      color: #ffd3f5;
    }
  }
  @media (max-width: 850px) {
    .list-editor form {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 650px) {
    .next-airing .airing-clock {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
    .detail-body {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      padding: 16px;
    }
    aside {
      display: grid;
      grid-template-columns: minmax(74px, 30%) minmax(0, 1fr);
      gap: 4px 12px;
      align-items: center;
      align-content: center;
      > :not(.q-img) {
        grid-column: 2;
        margin-top: 0;
      }
      .q-btn {
        font-size: 0.8rem;
        padding: 4px 8px;
      }
      .play-episode .q-btn__content {
        gap: 5px;
      }
    }
    aside.can-watch .q-img {
      grid-row: 1 / 3;
    }
    aside > .platforms {
      grid-column: 1 / -1;
      order: 1;
      margin-top: 8px;
    }
    aside .q-img {
      max-width: 140px;
      margin: auto;
    }
    aside .tooltip-button, aside .q-btn {
      max-width: 280px;
    }
  }
  @media (max-width: 310px) {
    aside {
      grid-template-columns: minmax(0, 1fr);
      justify-items: center;
      gap: 8px;
      > :not(.q-img) {
        grid-column: 1;
      }
      &.can-watch .q-img {
        grid-row: auto;
      }
    }
  }
}
</style>
