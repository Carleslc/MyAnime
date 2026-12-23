import { markRaw } from 'vue';
import Backend from '@/api/Backend';
import { MyAnimeList } from '@/api/MyAnimeList';
import { defaults } from '@/mixins/configuration';

export function newState() {
  const backend = markRaw(new Backend());
  const defaultAPI = markRaw(new MyAnimeList());
  return {
    backend,
    authNeeded: false,
    api: defaultAPI,
    picture: defaultAPI.image,
    language: defaults.language,
    username: defaults.username,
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
