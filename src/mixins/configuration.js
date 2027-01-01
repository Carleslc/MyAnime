import { animeTypes, availableGenres } from '@/model/filters';
import { formatType } from '@/model/catalogue';
import { providers, restoreProviders } from '@/model/providers';
import { browserLanguage, i18n, languagePacks } from '@/boot/i18n';
import { is } from 'quasar';
import { trackers } from '@/api/trackers';
import { mapFields } from 'vuex-map-fields';

function newConfig(showRx) {
  const genres = Array.from(availableGenres(showRx), ([value, key]) => ({ value, label: i18n.t('genres.' + key) }));
  genres.sort((a, b) => a.label.localeCompare(b.label));
  return Object.freeze({
    genres,
    airingStatuses: [
      { label: i18n.t('alreadyAired'), value: 'already-aired' },
      { label: i18n.t('notYetAired'), value: 'not-yet-aired' },
    ],
    animeTypes: animeTypes.map((value) => ({ value, label: formatType(value, i18n.t) })),
    statuses: {
      watching: {
        label: i18n.t('status.watching'),
        icon: 'visibility',
      },
      'on-hold': {
        label: i18n.t('status.onHold'),
        icon: 'pause',
      },
      'plan-to-watch': {
        label: i18n.t('status.planToWatch'),
        icon: 'watch_later',
      },
    },
  });
}

const defaultConfig = newConfig();

export const defaults = {
  language: browserLanguage,
  tracker: 'MyAnimeList',
  usernames: {},
  status: 'watching',
  providersByLanguage: {
    es: providers[0],
    en: providers[0],
  },
  providerOrder: {},
  providersByAnimeTitle: {},
  genreFilter: [],
  showRx: false,
  airingStatusFilter: defaultConfig.airingStatuses.map((status) => status.value),
  typeFilter: defaultConfig.animeTypes.map((type) => type.value),
  titlesByAnimeId: {
    MyAnimeList: {},
  },
};

const settings = Object.keys(defaults);
const providerSettings = ['providersByLanguage', 'providersByAnimeTitle'];

export default {
  data() {
    return {
      hasSavedSettings: false,
    };
  },
  computed: {
    ...mapFields('store', settings),
    config() {
      return newConfig(this.showRx);
    },
    storageKeys() {
      return [...settings, 'username', ...trackers.map((name) => 'auth.' + name)];
    },
  },
  created() {
    const storage = this.$q.localStorage;
    this.hasSavedSettings = this.storageKeys.some(storage.hasItem);
    for (const key of settings) {
      const value = storage.getItem(key);
      if (value == null || key === 'tracker') continue;
      if (providerSettings.includes(key)) {
        this[key] = restoreProviders(value, key === 'providersByLanguage', this.language);
      } else if (key !== 'language' || Object.hasOwn(languagePacks, value)) {
        this[key] = value;
      }
    }

    // Older versions only stored the MyAnimeList username.
    const legacy = storage.getItem('username');
    if (legacy && !this.usernames.MyAnimeList) {
      this.usernames = { ...this.usernames, MyAnimeList: legacy };
      storage.set('usernames', this.usernames);
    }
    if (legacy) storage.remove('username');
    this.$store.commit('store/setUsername', this.usernames[this.tracker] || '');

    for (const key of settings) {
      this.$watch(key, (value) => {
        // Resetting Vuex also runs these watchers. Keep defaults out of storage.
        if (is.deepEqual(value, defaults[key])) {
          storage.remove(key);
        } else if (providerSettings.includes(key)) {
          storage.set(key, Object.fromEntries(Object.entries(value).map(([id, provider]) => [id, provider.label])));
        } else {
          storage.set(key, value);
        }
        this.hasSavedSettings = this.storageKeys.some(storage.hasItem);
      }, { deep: true });
    }
    this.cleanGenreFilter();
  },
  methods: {
    cleanGenreFilter() {
      const genres = availableGenres(this.showRx);
      const selected = this.genreFilter.filter((genre) => genres.has(genre));
      if (selected.length !== this.genreFilter.length) this.genreFilter = selected;
    },
    resetSettings() {
      const storage = this.$q.localStorage;
      for (const key of this.storageKeys) storage.remove(key);
      // The new API instance reads the saved session when it is created.
      this.$store.commit('store/clear');
      this.hasSavedSettings = false;
    },
  },
  watch: {
    showRx: 'cleanGenreFilter',
    language(locale) {
      if (i18n.locale.value !== locale) {
        i18n.locale.value = locale;
        this.$q.lang.set(languagePacks[locale]);
      }
    },
  },
};
