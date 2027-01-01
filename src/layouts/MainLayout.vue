<template>
  <q-layout view="hHr lpR fFr" :style="{ '--scrollbar-width': scrollbarWidth + 'px' }">
    <q-header>
      <q-toolbar class="row justify-between items-center q-pa-md no-wrap">
        <div class="col-auto row items-center no-wrap" :style="hiddenIfSettings">
          <div class="row justify-between items-center no-wrap">
            <avatar icon class="col-shrink q-mr-lg gt-xxs" />
            <user-search class="col-grow" />
          </div>
        </div>
        <div v-if="settings" class="col row justify-around items-center">
          <div class="col-auto text-h4">MyAnime</div>
        </div>
        <div v-else class="col row justify-end items-center no-wrap" @mousedown.prevent>
          <provider-select
            ref="providerSelect"
            :model-value="provider"
            dark
            icon
            class="col-auto q-mx-auto gt-xsm"
            @update:model-value="setProvider"
          />
          <div v-if="$route.name === 'home'" class="col-auto q-gutter-x-lg q-mr-auto row justify-between gt-md">
            <status-select
              v-model="airingStatusFilter"
              icon="ondemand_video"
              :caption="$t('animeStatusFilter')"
              :options="config.airingStatuses"
              class="col-auto gt-md"
            />
            <status-select
              v-model="typeFilter"
              icon="tv"
              :caption="$t('animeTypeFilter')"
              :options="config.animeTypes"
              class="col-auto gt-md"
            />
          </div>
          <div class="col-auto row justify-end q-gutter-x-md">
            <calendar-button icon class="col-shrink gt-xs" :query="calendarQuery" />
          </div>
        </div>
        <q-btn
          id="settings"
          :aria-label="$t('settings')"
          flat
          icon="settings"
          class="col-shrink q-ml-md q-py-xs"
          @click="settings = !settings"
          @keydown.esc="settings = false"
        />
      </q-toolbar>
      <q-tabs
        :model-value="$route.name === 'home' ? status : $route.name"
        @update:model-value="navigateTab"
        inline-label
        align="justify"
        active-color="white"
        indicator-color="transparent"
        class="text-grey-4"
      >
        <q-tab
          v-for="(s, k) in config.statuses"
          :key="k"
          :name="k"
          :icon="s.icon"
          :aria-label="s.label"
          :label="$q.screen.width > 288 ? s.label : undefined"
          :class="{ 'q-px-xs': $q.screen.lt.sm }"
        />
        <q-tab
          name="search"
          icon="manage_search"
          :aria-label="$t('catalogue.search')"
          :label="$q.screen.width > 540 ? $t('catalogue.search') : undefined"
          class="catalogue-tab"
        />
      </q-tabs>
    </q-header>

    <q-drawer v-model="settings" :breakpoint="1152" side="right" class="bg-primary text-white">
      <q-list v-if="settings" dark class="settings-panel column justify-start full-height no-wrap">
        <avatar size="64px" class="col-auto q-pt-md" />
        <div class="q-px-md q-pb-sm">
          <q-item-label header class="q-px-sm q-py-xs">{{ $t('tracker') }}</q-item-label>
          <tracker-select />
        </div>
        <q-item-section class="col-auto">
          <calendar-button :query="calendarQuery" @click="settings = false" />
        </q-item-section>
        <div class="col row q-pt-lg content-between">
          <div class="col-auto full-width q-pl-md q-pr-sm">
            <q-item-section class="q-pt-sm">
              <q-item-label header class="q-px-sm">{{ $t('selectLanguage') }}</q-item-label>
              <language-select :key="language" v-model="language" class="q-pr-xs" />
            </q-item-section>
            <q-item-section class="q-pt-sm">
              <q-item-label header class="q-px-sm">{{ $t('selectProvider') }}</q-item-label>
              <provider-select
                :model-value="provider"
                dark
                icon
                align-tooltip-end
                class="q-pr-xs"
                @update:model-value="setProvider"
              />
            </q-item-section>
            <q-item-section class="q-pt-lg">
              <q-item-label header class="q-px-sm">{{ $t('animeStatus') }}</q-item-label>
              <status-select
                v-model="airingStatusFilter"
                :disable="$route.name !== 'home'"
                icon="ondemand_video"
                :options="config.airingStatuses"
                class="q-pr-xs"
              />
              <q-item-label v-if="$route.name !== 'home'" caption class="q-px-sm q-pt-xs">
                {{ $t('listsOnly') }}
              </q-item-label>
            </q-item-section>
            <q-item-section class="q-pt-sm">
              <q-item-label header class="q-px-sm">{{ $t('animeType') }}</q-item-label>
              <status-select
                v-model="typeFilter"
                :disable="!filtersAvailable"
                icon="tv"
                :options="config.animeTypes"
                class="q-pr-xs"
              />
              <q-item-label v-if="!filtersAvailable" caption class="q-px-sm q-pt-xs">
                {{ $t('listsAndCalendar') }}
              </q-item-label>
            </q-item-section>
            <q-item-section class="q-pt-sm">
              <q-item-label header class="q-px-sm">{{ $t('genre') }}</q-item-label>
              <status-select
                v-model="genreFilter"
                :disable="!filtersAvailable"
                icon="movie_filter"
                options-dense
                empty-means-any
                :reset-label="genreFilter.length && filtersAvailable ? $t('schedule.anyGenre') : undefined"
                :options="config.genres"
                class="q-pr-xs"
              />
              <q-item-label v-if="!filtersAvailable" caption class="q-px-sm q-pt-xs">
                {{ $t('listsAndCalendar') }}
              </q-item-label>
            </q-item-section>
            <q-item-section class="q-pt-md q-px-sm">
              <q-toggle v-model="showRx" dense dark color="accent" :label="$t('showRx')" />
            </q-item-section>
          </div>
          <div class="col-auto row justify-center q-mt-auto full-width">
            <reset-button class="col-auto full-width q-py-sm" :disable="!hasSavedSettings" @reset="resetSettings" />
          </div>
        </div>
      </q-list>
    </q-drawer>

    <q-page-container>
      <q-page padding class="gradient" :style-fn="overlappingFooter">
        <router-view :key="tracker + '/' + username" />
      </q-page>
    </q-page-container>

    <password-dialog :key="tracker" />
    <q-footer class="row justify-end" @mousedown.prevent>
      <tooltip-button
        unelevated
        color="accent"
        icon="description"
        class="square"
        :aria-label="$t('aboutApp')"
        :tooltip="$t('aboutApp')"
        @click="info = true"
      />
      <q-dialog v-model="info" class="about-dialog" transition-show="jump-up" transition-hide="jump-down">
        <about style="width: 1000px; max-width: 100%;" @search="showLists" />
      </q-dialog>
      <q-btn
        square
        unelevated
        color="accent"
        type="a"
        :icon="fabGithub"
        draggable="false"
        href="https://github.com/Carleslc/MyAnime"
        aria-label="GitHub"
        target="_blank"
        class="square github-link"
      />
      <support-me class="square q-px-lg" />
    </q-footer>
  </q-layout>
</template>

<script>
import { consumeCallback } from '@/router';
import { computed } from 'vue';
import { scroll } from 'quasar';
import { fabGithub } from '@quasar/extras/fontawesome-v7';
import TooltipButton from '@/components/TooltipButton.vue';
import config from '@/mixins/configuration';
import { registerKeyListeners } from '@/mixins/keyboard';
import { mapState, mapGetters, mapMutations, mapActions } from 'vuex';

export default {
  components: { TooltipButton },
  mixins: [
    config,
    registerKeyListeners({
      down: 'showProviderPopup',
    }),
  ],
  provide() {
    return { filterConfig: computed(() => this.config) };
  },
  data() {
    return {
      fabGithub,
      scrollbarWidth: scroll.getScrollbarWidth(),
      calendarQuery: {},
      settings: false,
      info: false,
    };
  },
  computed: {
    ...mapState('store', ['api', 'userFetched', 'username']),
    ...mapGetters('store', ['provider', 'isLoading', 'isFetched', 'hasUsername']),
    filtersAvailable() {
      return ['home', 'calendar'].includes(this.$route.name);
    },
    hiddenIfSettings() {
      return this.settings ? 'display: none' : undefined;
    },
  },
  watch: {
    $route: {
      immediate: true,
      handler(route) {
        if (route.name === 'calendar') {
          const { day, season, mine } = route.query;
          this.calendarQuery = { day, season, mine };
        }
      },
    },
    status() {
      this.updateFetched();
    },
    isFetched() {
      this.updateAnimes();
    },
    isLoading() {
      this.updateAnimes();
    },
  },
  async created() {
    const callback = consumeCallback();
    this.info = !this.hasSavedSettings && callback === undefined;
    if (callback && this.tracker === 'AniList') {
      return this.login({ authorization: callback });
    } else if (callback !== undefined) {
      this.$q.notify({ type: 'negative', message: this.$t('oauthFailed') });
    }
    if (this.hasUsername) this.searchUser(this.username);
  },
  mounted() {
    this.syncClock();
    document.addEventListener('visibilitychange', this.syncClock);
    window.addEventListener('focus', this.syncClock);
    this.refresh = setInterval(() => {
      if (this.userFetched || ['anime', 'calendar'].includes(this.$route.name)) this.fetchCalendar();
    }, 3600000);
  },
  beforeUnmount() {
    document.removeEventListener('visibilitychange', this.syncClock);
    window.removeEventListener('focus', this.syncClock);
    clearTimeout(this.clock);
    clearInterval(this.refresh);
  },
  methods: {
    ...mapMutations('store', ['setProvider', 'updateFetched', 'tick']),
    ...mapActions('store', ['fetchAnimes', 'fetchCalendar', 'login', 'searchUser']),
    syncClock() {
      clearTimeout(this.clock);
      this.tick();
      this.clock = setTimeout(this.syncClock, 60000 - (Date.now() % 60000));
    },
    showLists() {
      this.info = false;
      if (this.$route.name !== 'home') this.$router.push({ name: 'home' });
    },
    navigateTab(name) {
      if (name === 'search') {
        const q = this.$store.state.store.catalogue?.query;
        this.$router.push({ name, query: q ? { q } : {} });
      } else {
        this.status = name;
        if (this.$route.name !== 'home') this.$router.push({ name: 'home' });
      }
    },
    overlappingFooter(offset) {
      const footerHeight = '41px';
      return { minHeight: `calc(100vh - ${offset}px + ${footerHeight})` };
    },
    updateAnimes() {
      if (this.userFetched && !this.isFetched && !this.isLoading && this.hasUsername && !this.api.hasError) {
        this.fetchAnimes();
      }
    },
    showProviderPopup() {
      if (!document.activeElement?.closest('.anime-details, .catalogue-search, .anime-calendar, .q-menu')) {
        this.$refs.providerSelect?.showPopup();
      }
    },
  },
};
</script>
