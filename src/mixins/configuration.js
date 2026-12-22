import { providers, restoreProviders } from '@/model/providers';
import { browserLanguage, i18n, languagePacks } from '@/boot/i18n';
import { is } from 'quasar';
import { mapFields } from 'vuex-map-fields';

function newConfig() {
  const genres = [
    { label: i18n.t('genres.action'), value: 'action' },
    { label: i18n.t('genres.adventure'), value: 'adventure' },
    { label: i18n.t('genres.cars'), value: 'cars' },
    { label: i18n.t('genres.comedy'), value: 'comedy' },
    { label: i18n.t('genres.dementia'), value: 'dementia' },
    { label: i18n.t('genres.demons'), value: 'demons' },
    { label: i18n.t('genres.drama'), value: 'drama' },
    { label: i18n.t('genres.ecchi'), value: 'ecchi' },
    { label: i18n.t('genres.fantasy'), value: 'fantasy' },
    { label: i18n.t('genres.game'), value: 'game' },
    { label: i18n.t('genres.harem'), value: 'harem' },
    { label: i18n.t('genres.hentai'), value: 'hentai' },
    { label: i18n.t('genres.historical'), value: 'historical' },
    { label: i18n.t('genres.horror'), value: 'horror' },
    { label: i18n.t('genres.josei'), value: 'josei' },
    { label: i18n.t('genres.kids'), value: 'kids' },
    { label: i18n.t('genres.magic'), value: 'magic' },
    { label: i18n.t('genres.martialArts'), value: 'martial arts' },
    { label: i18n.t('genres.mecha'), value: 'mecha' },
    { label: i18n.t('genres.military'), value: 'military' },
    { label: i18n.t('genres.music'), value: 'music' },
    { label: i18n.t('genres.mystery'), value: 'mystery' },
    { label: i18n.t('genres.parody'), value: 'parody' },
    { label: i18n.t('genres.police'), value: 'police' },
    { label: i18n.t('genres.psychological'), value: 'psychological' },
    { label: i18n.t('genres.romance'), value: 'romance' },
    { label: i18n.t('genres.samurai'), value: 'samurai' },
    { label: i18n.t('genres.school'), value: 'school' },
    { label: i18n.t('genres.scifi'), value: 'sci-fi' },
    { label: i18n.t('genres.seinen'), value: 'seinen' },
    { label: i18n.t('genres.shoujo'), value: 'shoujo' },
    { label: i18n.t('genres.shoujoAi'), value: 'shoujo ai' },
    { label: i18n.t('genres.shounen'), value: 'shounen' },
    { label: i18n.t('genres.shounenAi'), value: 'shounen ai' },
    { label: i18n.t('genres.sliceOfLife'), value: 'slice of life' },
    { label: i18n.t('genres.space'), value: 'space' },
    { label: i18n.t('genres.sports'), value: 'sports' },
    { label: i18n.t('genres.superPower'), value: 'super power' },
    { label: i18n.t('genres.supernatural'), value: 'supernatural' },
    { label: i18n.t('genres.thriller'), value: 'thriller' },
    { label: i18n.t('genres.vampire'), value: 'vampire' },
    { label: i18n.t('genres.yaoi'), value: 'yaoi' },
    { label: i18n.t('genres.yuri'), value: 'yuri' },
  ];
  genres.sort((a, b) => a.label.localeCompare(b.label));
  return Object.freeze({
    genres,
    airingStatuses: [
      { label: i18n.t('alreadyAired'), value: 'already-aired' },
      { label: i18n.t('notYetAired'), value: 'not-yet-aired' },
    ],
    animeTypes: [
      { label: 'TV', value: 'tv' },
      { label: 'OVA', value: 'ova' },
      { label: i18n.t('movie'), value: 'movie' },
      { label: i18n.t('special'), value: 'special' },
      { label: 'ONA', value: 'ona' },
      { label: i18n.t('music'), value: 'music' },
    ],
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
  username: '',
  status: 'watching',
  providersByLanguage: {
    es: providers[0],
    en: providers[0],
  },
  providerOrder: {},
  providersByAnimeTitle: {},
  genreFilter: [],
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
      config: defaultConfig,
      hasSavedSettings: false,
    };
  },
  computed: {
    ...mapFields('store', settings),
    storageKeys() {
      return [...settings, this.api.authKey];
    },
  },
  created() {
    const storage = this.$q.localStorage;
    this.hasSavedSettings = this.storageKeys.some(storage.hasItem);
    for (const key of settings) {
      const value = storage.getItem(key);
      if (value == null) continue;
      if (providerSettings.includes(key)) {
        this[key] = restoreProviders(value, key === 'providersByLanguage', this.language);
      } else if (key !== 'language' || Object.hasOwn(languagePacks, value)) {
        this[key] = value;
      }
    }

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
  },
  methods: {
    resetSettings() {
      const storage = this.$q.localStorage;
      for (const key of this.storageKeys) storage.remove(key);
      // The new API instance reads the saved session when it is created.
      this.$store.commit('store/clear');
      this.hasSavedSettings = false;
    },
  },
  watch: {
    language(locale) {
      if (i18n.locale.value !== locale) {
        i18n.locale.value = locale;
        this.$q.lang.set(languagePacks[locale]);
        this.config = newConfig();
      }
    },
  },
};
