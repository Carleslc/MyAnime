import { markRaw } from 'vue';
import Backend from '@/api/Backend';
import { createTracker } from '@/api/trackers';
import { LocalStorage } from 'quasar';
import { defaults } from '@/mixins/configuration';

export function newState() {
  const backend = markRaw(new Backend());
  const defaultAPI = createTracker(LocalStorage.getItem('tracker'));
  return {
    backend,
    authNeeded: false,
    api: defaultAPI,
    tracker: defaultAPI.name,
    usernames: {},
    signedIn: false,
    picture: defaultAPI.image,
    language: defaults.language,
    username: '',
    status: defaults.status,
    providerOrder: {},
    providersByLanguage: { ...defaults.providersByLanguage },
    providersByAnimeTitle: { ...defaults.providersByAnimeTitle },
    titlesByAnimeId: { [defaultAPI.name]: {} },
    airingStatusFilter: defaults.airingStatusFilter,
    typeFilter: defaults.typeFilter,
    genreFilter: defaults.genreFilter,
    showRx: defaults.showRx,
    loading: 0,
    fetched: false,
    userFetched: false,
    animes: {
      watching: [],
      'on-hold': [],
      'plan-to-watch': [],
    },
    catalogue: null,
    seasons: {},
    calendar: {},
    calendarLists: null,
    airingAnimes: [],
    calendarFailed: false,
    now: Date.now(),
  };
}

export default newState;
