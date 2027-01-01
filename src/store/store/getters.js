import { animeTypes, hasGenreFilter, matchesFilters } from '@/model/filters';
import { getField } from 'vuex-map-fields';
import { isBlank } from '@/utils/strings';
import { providers, providersFor, trackingProvider } from '@/model/providers';

export default {
  getField,
  matchesFilters(state) {
    return (anime) => matchesFilters(state, anime);
  },
  hasGenreFilter,
  hasFilters({ typeFilter }, getters) {
    return typeFilter.length !== animeTypes.length || getters.hasGenreFilter;
  },
  animesFilterByStatus({ animes, status }) {
    return animes[status];
  },
  isFetched({ fetched }) {
    return fetched;
  },
  isLoading({ loading }) {
    return loading > 0;
  },
  hasUsername({ username }) {
    return !isBlank(username);
  },
  resolveProvider({ api }) {
    const tracker = trackingProvider(api);
    return (option) => option === providers[0] ? tracker : option;
  },
  providerByAnimeTitle({ providersByAnimeTitle }, getters) {
    return (title) => getters.resolveProvider(providersByAnimeTitle[title]) || getters.provider;
  },
  providers({ language, providerOrder }, getters) {
    return providersFor(language, providerOrder[language]).map(getters.resolveProvider);
  },
  provider({ providersByLanguage, language }, getters) {
    return getters.resolveProvider(providersByLanguage[language]);
  },
  titleByAnimeId({ api, titlesByAnimeId }) {
    return (id) => titlesByAnimeId[api.name]?.[id];
  },
};
