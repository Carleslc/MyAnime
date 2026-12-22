<template>
  <q-layout view="hHr lpR fFr">
    <q-header>
      <q-toolbar class="row justify-between items-center q-pa-md no-wrap">
        <div class="col-auto row items-center no-wrap" :style="hiddenIfSettings">
          <div class="row justify-between items-center no-wrap">
            <avatar icon class="col-shrink q-mr-lg gt-xxs" />
            <user-search auto-load class="col-grow" />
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
            <calendar-button icon class="col-shrink gt-xs" />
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
      <q-list v-if="settings" dark class="column justify-start full-height">
        <avatar size="72px" class="col-auto q-py-md" />
        <q-item-section class="col-auto">
          <calendar-button @click="settings = false" />
        </q-item-section>
        <div class="col row q-pt-lg">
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
                icon="ondemand_video"
                :options="config.airingStatuses"
                class="q-pr-xs"
              />
            </q-item-section>
            <q-item-section class="q-pt-sm">
              <q-item-label header class="q-px-sm">{{ $t('animeType') }}</q-item-label>
              <status-select v-model="typeFilter" icon="tv" :options="config.animeTypes" class="q-pr-xs" />
            </q-item-section>
            <q-item-section class="q-pt-sm">
              <q-item-label header class="q-px-sm">{{ $t('genre') }}</q-item-label>
              <status-select
                v-model="genreFilter"
                icon="movie_filter"
                options-dense
                and
                :options="config.genres"
                class="q-pr-xs"
              />
            </q-item-section>
          </div>
          <div class="col-auto row justify-center q-mt-auto full-width">
            <reset-button class="col-auto full-width q-pb-sm" :disable="!hasSavedSettings" @reset="resetSettings" />
          </div>
        </div>
      </q-list>
    </q-drawer>

    <q-page-container>
      <q-page padding class="gradient" :style-fn="overlappingFooter">
        <router-view />
      </q-page>
    </q-page-container>

    <password-dialog />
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
  data() {
    return {
      fabGithub,
      settings: false,
      info: false,
    };
  },
  computed: {
    ...mapState('store', ['api', 'userFetched']),
    ...mapGetters('store', ['provider', 'isLoading', 'isFetched', 'hasUsername']),
    hiddenIfSettings() {
      return this.settings ? 'display: none' : undefined;
    },
  },
  watch: {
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
  created() {
    this.info = !this.hasSavedSettings;
  },
  mounted() {
    this.clock = setInterval(this.tick, 60000);
    this.refresh = setInterval(() => {
      if (this.userFetched || ['anime', 'calendar'].includes(this.$route.name)) this.fetchCalendar();
    }, 3600000);
  },
  beforeUnmount() {
    clearInterval(this.clock);
    clearInterval(this.refresh);
  },
  methods: {
    ...mapMutations('store', ['setProvider', 'updateFetched', 'tick']),
    ...mapActions('store', ['fetchAnimes', 'fetchCalendar']),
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
