import { AuthenticationNeededException, notifyError } from '@/utils/errors';

function withLoading(commit, promise) {
  commit('loading');
  return promise
    .catch((e) => {
      if (e instanceof AuthenticationNeededException) {
        commit('setAuthNeeded', true);
      } else {
        notifyError(e);
      }
    })
    .finally(() => {
      commit('loaded');
    });
}

export default {
  async login({ commit, state }, { username, password }) {
    state.api.commit = commit;
    const success = await withLoading(commit, state.api.auth(username, password));
    if (success) commit('setUsername', username);
    return success;
  },
  fetchAnimes({ commit, state }, next = false) {
    const { api, username, status, animes: lists } = state;
    return withLoading(
      commit,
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
  searchUser({ commit, dispatch, state }, username) {
    state.api.commit = commit;
    commit('setCatalogue', null);
    commit('setUserFetched', false);
    commit('resetAnimes');
    if (username !== state.username) {
      commit('logout');
      commit('setUsername', username);
      commit('setPicture', state.api.image);
    }
    dispatch('updatePicture');
    return withLoading(
      commit,
      dispatch('fetchAnimes').then((animes) => {
        // The first search may only open the sign-in dialog.
        if (!animes || state.api.hasError || state.username !== username) return;
        commit('setUserFetched', true);
        dispatch('fetchCalendar');
      }),
    );
  },
  updatePicture({ commit, state: { api, username } }) {
    return withLoading(
      commit,
      api.getUserPicture(username).then((picture) => {
        commit('setPicture', picture || api.image);
      }),
    );
  },
  removeFromList({ commit, dispatch, state }, id) {
    const { username, api } = state;
    return withLoading(
      commit,
      api.removeFromList(id).then((response) => {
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
      commit,
      api.saveListStatus(changes).then((response) => {
        if (!response.ok || !response.data?.status || username !== state.username) return;
        commit('updateCatalogue', { id: changes.anime.id, update: response.data });
        // Moving an entry changes the offsets of both paginated lists.
        commit('resetAnimes');
        dispatch('fetchAnimes');
        return response.data;
      }),
    );
  },
  updateEpisode({ commit, state: { api } }, anime) {
    return withLoading(
      commit,
      api.updateEpisode(anime).then((response) => {
        if (response.ok) {
          commit('updateCatalogue', { id: anime.id, update: response.data });
          commit('applyEpisodeUpdate', { anime, update: response.data });
        }
        return response;
      }),
    );
  },
};
