import { AuthenticationNeededException, notifyError } from '@/utils/errors';
import { createTracker } from '@/api/trackers';
import { i18n } from '@/boot/i18n';

function bindAuth(api, state, commit) {
  // A refresh from a previous service must never set the active credentials.
  api.commit = (key, value) => {
    if (api === state.api) commit(key, value);
  };
}

function withLoading({ commit, state }, promise) {
  const { api } = state;
  commit('loading');
  return promise
    .catch((e) => {
      if (state.api !== api) return;
      if (e instanceof AuthenticationNeededException) {
        commit('setSignedIn', false);
        commit('setAuthNeeded', true);
      } else if (api.connect) {
        const key = e.response?.data?.error === 'invalid_grant' ? 'invalidGrant' : 'trackerError';
        notifyError(i18n.t(key, { api: api.name }));
      } else {
        notifyError(e);
      }
    })
    .finally(() => {
      commit('loaded');
    });
}

export default {
  switchTracker({ commit, dispatch, state }, name) {
    if (state.api.name === name) return;
    commit('setAPI', createTracker(name));
    commit('resetAnimes');
    if (state.username) return dispatch('searchUser', state.username);
  },
  signOut({ commit, state }) {
    commit('logout');
    commit('setUsername', '');
    commit('setAPI', createTracker(state.api.name));
    commit('resetAnimes');
  },
  async login({ commit, state, dispatch }, { username, password, authorization }) {
    const { api } = state;
    bindAuth(api, state, commit);
    const request = authorization ? api.auth(authorization) : api.auth(username, password);
    const success = await withLoading({ commit, state }, request);
    if (api !== state.api || !success) return false;
    commit('setUsername', api.profile?.username || username);
    commit('setAuthNeeded', false);
    await dispatch('searchUser', { username: state.username, profile: api.profile });
    return true;
  },
  fetchAnimes({ commit, state }, next = false) {
    const { api, username, status, animes: lists } = state;
    return withLoading(
      { commit, state },
      api.getAnimes(username, status, next).then((animes) => {
        if (state.animes !== lists) return;
        commit(next ? 'addAnimes' : 'setAnimes', {
          status,
          animes,
        });
        commit('updateFetched');
        return animes;
      }),
    );
  },
  async fetchMoreAnimes({ dispatch, state: { api, username, status } }) {
    if (api.hasNext(username, status)) {
      await dispatch('fetchAnimes', true);
    }
    return api.hasNext(username, status);
  },
  async fetchCalendar({ commit, state: { backend } }) {
    try {
      commit('setCalendar', await backend.getCalendar());
    } catch (error) {
      // Keep the last schedule and allow MAL broadcast estimates while offline.
      commit('calendarUnavailable');
      console.warn('Calendar unavailable', error.message);
    }
  },
  searchUser({ commit, dispatch, state }, input) {
    const { username, profile } = typeof input === 'string' ? { username: input } : input;
    const { api } = state;
    bindAuth(api, state, commit);
    commit('setCatalogue', null);
    commit('setUserFetched', false);
    commit('setSignedIn', false);
    commit('resetAnimes');
    if (username !== state.username) {
      commit('logout');
      commit('setPicture', api.image);
      commit('setUsername', api.connect ? '' : username);
    }
    const lists = state.animes;
    async function load() {
      if (api.connect) {
        const user = profile || (await api.connect(username));
        if (state.animes !== lists) return;
        commit('setUsername', user.username);
        commit('setPicture', user.picture || api.image);
      } else {
        dispatch('updatePicture');
      }
      const animes = await dispatch('fetchAnimes');
      if (!animes || api.hasError || state.animes !== lists) return;
      commit('setSignedIn', Boolean(api.accessToken));
      commit('setUserFetched', true);
      dispatch('fetchCalendar');
    }
    return withLoading({ commit, state }, load());
  },
  updatePicture({ commit, state }) {
    const { api, username } = state;
    return withLoading(
      { commit, state },
      api.getUserPicture(username).then((picture) => {
        if (api === state.api && username === state.username) commit('setPicture', picture || api.image);
      }),
    );
  },
  removeFromList({ commit, dispatch, state }, target) {
    const { id, entryId } = typeof target === 'object' ? target : { id: target };
    const { username, api } = state;
    return withLoading(
      { commit, state },
      api.removeFromList(id, entryId).then((response) => {
        if (!response.ok || username !== state.username || api !== state.api) return false;
        commit('updateCatalogue', { id, update: undefined });
        commit('resetAnimes');
        dispatch('fetchAnimes');
        return true;
      }),
    );
  },
  saveListStatus({ commit, dispatch, state }, changes) {
    const { username, api } = state;
    return withLoading(
      { commit, state },
      api.saveListStatus(changes).then((response) => {
        if (!response.ok || !response.data?.status || username !== state.username || api !== state.api) return;
        commit('updateCatalogue', { id: changes.anime.id, update: response.data });
        // Moving an entry changes the offsets of both paginated lists.
        commit('resetAnimes');
        dispatch('fetchAnimes');
        return response.data;
      }),
    );
  },
  updateEpisode({ commit, state }, anime) {
    const { api, username } = state;
    return withLoading(
      { commit, state },
      api.updateEpisode(anime).then((response) => {
        if (api !== state.api || username !== state.username) return;
        if (response.ok) {
          commit('updateCatalogue', { id: anime.id, update: response.data });
          commit('applyEpisodeUpdate', { anime, update: response.data });
        }
        return response;
      }),
    );
  },
};
