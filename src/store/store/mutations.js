import { updateField } from 'vuex-map-fields';
import { providersFor, savedProvider } from '@/model/providers';
import { newState } from './state';

function sorted({ status, animes }) {
  if (status === 'plan-to-watch') {
    animes.sort((a, b) => {
      if (a.airingStatus === 'currently airing' && b.airingStatus !== 'currently airing') {
        return -1;
      }
      if (b.airingStatus === 'currently airing' && a.airingStatus !== 'currently airing') {
        return 1;
      }
      if (a.airingStatus === 'not yet aired' && b.airingStatus === 'not yet aired' && a.airingDate && b.airingDate) {
        return a.airingDate.diff(b.airingDate, 'minutes').toObject().minutes;
      }
      return b.updatedAt.diff(a.updatedAt, 'minutes').toObject().minutes;
    });
  }
  return animes;
}

export default {
  updateField,
  setAnimes(state, payload) {
    state.animes[payload.status] = sorted(payload);
  },
  addAnimes(state, payload) {
    state.animes[payload.status].push(...sorted(payload));
  },
  setCatalogue(state, results) {
    state.catalogue = results;
  },
  setSeason(state, { key, items }) {
    state.seasons[key] = { items, updatedAt: Date.now() };
  },
  updateCatalogue(state, { id, update }) {
    state.calendarLists = null;
    for (const results of [state.catalogue, ...Object.values(state.seasons || {})]) {
      const item = results?.items.find((entry) => entry.id === id);
      if (item) item.my_list_status = update;
    }
  },
  resetAnimes(state) {
    state.calendarLists = null;
    state.api.resetOffsets();
    state.fetched = false;
    state.animes = {
      watching: [],
      'on-hold': [],
      'plan-to-watch': [],
    };
  },
  updateFetched(state) {
    state.fetched = state.api.isFetched(state.username, state.status);
  },
  setAPI(state, api) {
    state.api = api;
    state.tracker = api.name;
    state.authNeeded = false;
    state.signedIn = false;
    state.userFetched = false;
    state.picture = api.image;
    state.catalogue = null;
    state.seasons = {};
    state.username = state.usernames[api.name] || '';
  },
  setSignedIn(state, value) {
    state.signedIn = value;
  },
  setUsername(state, username) {
    // Login and account changes invalidate personal list badges. Initial list loading does not.
    state.seasons = {};
    state.username = username;
    if (state.usernames) {
      if (username) state.usernames[state.api.name] = username;
      else delete state.usernames[state.api.name];
    }
  },
  setPicture(state, picture) {
    state.picture = picture;
  },
  setUserFetched(state, userFetched) {
    state.userFetched = userFetched;
  },
  applyEpisodeUpdate(state, { anime, update }) {
    const status = update.status.replace(/_/g, '-');
    anime.lastWatchedEpisode = update.num_episodes_watched;
    anime.watchStartDate = update.start_date || anime.watchStartDate;
    anime.watchFinishDate = update.finish_date || anime.watchFinishDate;
    if (anime.my_list_status) anime.my_list_status = update;
    if (status === anime.status) return;

    const previous = state.animes[anime.status];
    const index = previous.indexOf(anime);
    if (index >= 0) previous.splice(index, 1);
    anime.status = status;
    if (status === 'watching' && state.api.isFetched(state.username, status)) {
      // The list may have been refreshed while the update was in flight.
      const current = state.animes.watching.findIndex((item) => item.id === anime.id);
      if (current >= 0) state.animes.watching.splice(current, 1);
      state.animes.watching.unshift(anime);
    }
  },
  moveProvider({ language, providerOrder }, { from, to }) {
    const labels = providersFor(language, providerOrder[language]).map(({ label }) => label);
    if (from === to || !labels[from] || !labels[to]) return;
    const [label] = labels.splice(from, 1);
    labels.splice(to, 0, label);
    providerOrder[language] = labels;
  },
  setProvider(state, provider) {
    state.providersByLanguage[state.language] = savedProvider(provider);
  },
  setProviderByTitle(state, { title, provider }) {
    const option = savedProvider(provider);
    if (option === state.providersByLanguage[state.language]) {
      delete state.providersByAnimeTitle[title];
    } else {
      state.providersByAnimeTitle[title] = option;
    }
  },
  setAlternativeTitle(state, { anime, title }) {
    state.titlesByAnimeId[state.api.name] ??= {};
    if (title === anime.title) {
      delete state.titlesByAnimeId[state.api.name][anime.id];
    } else {
      state.titlesByAnimeId[state.api.name][anime.id] = title;
    }
  },
  tick(state) {
    state.now = Date.now();
  },
  setCalendar(state, { calendar, airingAnimes }) {
    state.calendar = calendar;
    state.airingAnimes = airingAnimes;
    state.calendarFailed = false;
  },
  setCalendarLists(state, lists) {
    state.calendarLists = { lists, updatedAt: Date.now() };
  },
  calendarUnavailable(state) {
    state.calendarFailed = true;
  },
  loading(state) {
    state.loading += 1;
  },
  loaded(state) {
    if (state.loading > 0) {
      state.loading -= 1;
    }
  },
  setAuthNeeded(state, needed) {
    state.authNeeded = needed;
  },
  clear(state) {
    Object.assign(state, newState());
  },
  setAuthInfo({ api }, { accessToken, refreshToken, expiration }) {
    // avoids mutation outside vuex store for token refresh
    api.accessToken = accessToken;
    api.refreshToken = refreshToken;
    api.expiration = expiration;
    api.updateAuthorization();
    api.saveAuthInfo();
  },
  logout({ api }) {
    api.logout();
  },
};
