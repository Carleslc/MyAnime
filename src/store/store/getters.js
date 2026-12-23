import { animeTypes, matchesFilters } from '@/model/filters';
import { getField } from 'vuex-map-fields';
import { isBlank } from '@/utils/strings';
import { providersFor } from '@/model/providers';

export default {
  getField,
  matchesFilters(state) {
    return (anime) => matchesFilters(state, anime);
  },
  hasFilters({ typeFilter, genreFilter }) {
    return typeFilter.length !== animeTypes.length || genreFilter.length > 0;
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
  providerByAnimeTitle({ providersByAnimeTitle }, getters) {
    return (title) => providersByAnimeTitle[title] || getters.provider;
  },
  providers({ language, providerOrder }) {
    return providersFor(language, providerOrder[language]);
  },
  provider({ providersByLanguage, language }) {
    return providersByLanguage[language];
  },
  titleByAnimeId({ api, titlesByAnimeId }) {
    return (id) => titlesByAnimeId[api.name][id];
  },
};
