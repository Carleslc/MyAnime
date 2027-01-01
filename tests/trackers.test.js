import { afterEach, expect, it, vi } from 'vitest';
import { DateTime } from 'luxon';
import { createStore } from 'vuex';
import { LocalStorage } from 'quasar';
import { AniList, takeAniListCallback } from '@/api/AniListTracker';
import { Kitsu } from '@/api/Kitsu';
import { createTracker, trackerOptions } from '@/api/trackers';
import { AuthenticationNeededException } from '@/utils/errors';
import { providers } from '@/model/providers';
import storeModule from '@/store/store';
import { newState } from '@/store/store/state';
import actions from '@/store/store/actions';
import mutations from '@/store/store/mutations';

vi.mock('quasar', () => ({
  LocalStorage: { getItem: vi.fn(), set: vi.fn(), remove: vi.fn() },
  Notify: { create: vi.fn() },
  openURL: vi.fn(),
}));
vi.mock('@/boot/i18n', () => ({ browserLanguage: 'en', i18n: { t: (key) => key } }));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

const credentials = () => ({ accessToken: 'fixture', expiration: DateTime.utc().plus({ days: 30 }) });
const alEntry = {
  id: 943,
  status: 'REPEATING',
  progress: 5,
  updatedAt: 1700000000,
  startedAt: { year: 2020, month: 8, day: 9 },
  media: {
    id: 120,
    idMal: 88,
    episodes: 12,
    format: 'TV_SHORT',
    genres: ['Action'],
    isAdult: true,
    title: { romaji: 'Title', english: 'English' },
    status: 'RELEASING',
    startDate: { year: 2019, month: 4 },
  },
};
const alPage = (entry, hasNextPage = false) => ({ Page: { mediaList: [entry], pageInfo: { hasNextPage } } });

it.each([
  ['MyAnimeList', 'https://myanimelist.net/anime/21/-/episode/5'],
  ['AniList', 'https://anilist.co/anime/21175'],
  ['Kitsu', 'https://kitsu.app/anime/21175'],
])('uses %s for the first provider and its destination', async (name, url) => {
  const store = createStore({ modules: { store: storeModule }, strict: true });
  await store.dispatch('store/switchTracker', name);
  const [first] = store.getters['store/providers'];
  expect(first).toBe(store.getters['store/provider']);
  expect(first.label).toBe(name);
  expect(first.value.url).toBe(store.state.store.api.homeUrl);
  expect(trackerOptions).toContainEqual({ label: name, value: name, icon: 'img:' + first.value.icon });
  expect(first.value.episodeUrl({ anime: { id: 21, mediaId: 21175 }, episode: 5 })).toBe(url);
});

it('keeps the provider order and per-title selection when switching services', async () => {
  const store = createStore({ modules: { store: storeModule }, strict: true });
  await store.dispatch('store/switchTracker', 'AniList');
  const [tracker, other] = store.getters['store/providers'];
  store.commit('store/setProvider', other);
  store.commit('store/setProviderByTitle', { title: 'Title', provider: tracker });
  store.commit('store/moveProvider', { from: 0, to: 2 });
  await store.dispatch('store/switchTracker', 'Kitsu');
  const options = store.getters['store/providers'];
  expect(options[2].label).toBe('Kitsu');
  expect(store.getters['store/providerByAnimeTitle']('Title')).toBe(options[2]);
  expect(store.getters['store/provider']).toBe(other);
  store.commit('store/setProvider', options[2]);
  store.commit('store/setProviderByTitle', { title: 'Title', provider: options[2] });
  expect(store.state.store.providersByAnimeTitle).toEqual({});
  expect(store.state.store.providersByLanguage.en).toBe(providers[0]);
});

it('paginates AniList, includes rewatches and keeps unmapped media distinct from MAL', async () => {
  const api = new AniList();
  api.query = vi
    .fn()
    .mockResolvedValueOnce({ User: { id: 7, name: 'Viewer', avatar: { large: 'avatar' } } })
    .mockResolvedValueOnce(alPage(alEntry, true))
    .mockResolvedValueOnce(alPage({ ...alEntry, media: { ...alEntry.media, idMal: null } }));
  expect(await api.connect('viewer')).toEqual({ id: 7, username: 'Viewer', picture: 'avatar' });
  const [anime] = await api.getAnimes('Viewer', 'watching');
  expect(api.query.mock.calls[1][1]).toEqual({ user: 7, page: 1, status: ['CURRENT', 'REPEATING'] });
  expect(anime).toMatchObject({
    id: 88,
    mediaId: 120,
    type: 'tv',
    status: 'watching',
    nextEpisode: 6,
    totalEpisodes: 12,
    watchStartDate: '2020-08-09',
    airingDatePrecision: 'month',
    genres: ['action'],
    rating: 'rx',
  });
  const [other] = await api.getAnimes('Viewer', 'watching', true);
  expect(api.query.mock.calls[2][1].page).toBe(2);
  expect(api.animeUrl(other)).toBe('https://anilist.co/anime/120');
  expect(providers[0].value.episodeUrl({ anime: other, title: other.title })).toContain('anime.php?q=Title');
  expect(api.hasNext('Viewer', 'watching')).toBe(false);
  await expect(api.updateEpisode(anime)).rejects.toBeInstanceOf(AuthenticationNeededException);
  expect(api.query).toHaveBeenCalledTimes(3);
});

it('uses the authorized AniList viewer, preserves dates and writes only native IDs', async () => {
  const api = new AniList();
  api.query = vi
    .fn()
    .mockResolvedValueOnce({ Viewer: { id: 70, name: 'Owner' } })
    .mockResolvedValueOnce(alPage(alEntry))
    .mockResolvedValueOnce({ SaveMediaListEntry: { ...alEntry, progress: 6 } })
    .mockResolvedValueOnce({ DeleteMediaListEntry: { deleted: true } });
  await api.auth(credentials());
  expect(api.profile.username).toBe('Owner');
  expect(LocalStorage.set).toHaveBeenCalledWith('auth.AniList', expect.objectContaining({ accessToken: 'fixture' }));
  const [anime] = await api.getAnimes('Owner', 'watching');
  const { data } = await api.updateEpisode(anime);
  expect(data).toMatchObject({ status: 'watching', num_episodes_watched: 6, start_date: '2020-08-09' });
  expect(JSON.parse(JSON.stringify(api.query.mock.calls[2][1]))).toEqual({
    media: 120,
    id: 943,
    progress: 6,
    status: 'REPEATING',
  });
  await api.removeFromList(anime.id, data.entryId);
  expect(api.query.mock.calls[3][1]).toEqual({ id: 943 });
});

it('rejects GraphQL errors even on HTTP success and never guesses an ambiguous media ID', async () => {
  const api = new AniList();
  api.axios.post = vi
    .fn()
    .mockResolvedValueOnce({ data: { errors: [{ message: 'denied' }], data: {} } })
    .mockResolvedValueOnce({ data: { data: { Page: { media: [{ id: 88 }, { id: 120 }] } } } });
  await expect(api.query('query')).rejects.toThrow();
  expect(await api.lookup(88)).toBeUndefined();
});

it('shares a paged AniList status index across catalogue views without loading the MAL session', async () => {
  LocalStorage.getItem.mockImplementation((key) => (key === 'auth.MyAnimeList' ? { accessToken: 'private' } : null));
  const api = new AniList();
  expect(api.catalogue.axios.defaults.headers.common.Authorization).toBeUndefined();
  api.profile = { id: 7 };
  api.query = vi.fn().mockResolvedValue({
    MediaListCollection: { hasNextChunk: false, lists: [{ entries: [alEntry] }, { entries: [alEntry] }] },
  });
  api.catalogue.searchAnime = async () => ({ items: [{ id: 88 }], more: false });
  api.catalogue.seasonAnime = async () => [{ id: 88 }, { id: 120 }];
  const [search, season] = await Promise.all([api.searchAnime('Title'), api.seasonAnime({})]);
  expect(search.items[0].my_list_status).toMatchObject({ status: 'watching', num_episodes_watched: 5 });
  expect(season[0].my_list_status.status).toBe('watching');
  expect(season[1].my_list_status).toBeUndefined();
  expect(api.query).toHaveBeenCalledOnce();
  expect(api.offsets).toEqual({});
});

it.each(['wrong', 'valid'])('scrubs the AniList callback and checks single-use OAuth state (%s)', (state) => {
  const session = new Map([['oauth.AniList', 'valid']]);
  vi.stubGlobal('sessionStorage', { getItem: (key) => session.get(key), removeItem: (key) => session.delete(key) });
  vi.stubGlobal('history', { replaceState: vi.fn() });
  vi.stubGlobal('location', { pathname: '/', search: '', hash: '#access_token=abc&expires_in=3600&state=' + state });
  expect(takeAniListCallback()?.accessToken).toBe(state === 'valid' ? 'abc' : undefined);
  expect(history.replaceState).toHaveBeenCalledWith(undefined, '', '/');
  expect(takeAniListCallback()).toBeNull();
});

const kitsuEntry = {
  type: 'libraryEntries',
  id: '321',
  attributes: { status: 'on_hold', progress: 4, startedAt: '2024-01-02T00:00:00Z', updatedAt: '2024-02-01T10:00:00Z' },
  relationships: { anime: { data: { type: 'anime', id: '12' } } },
};
const kitsuPage = {
  data: [kitsuEntry],
  included: [
    { type: 'genres', id: '12', attributes: { name: 'Comedy' } },
    { type: 'mappings', id: '12', attributes: { externalSite: 'myanimelist/anime', externalId: '21' } },
    {
      type: 'anime',
      id: '12',
      attributes: { canonicalTitle: 'One Piece', subtype: 'TV', status: 'current' },
      relationships: {
        mappings: { data: [{ id: '12', type: 'mappings' }] },
        genres: { data: [{ id: '12', type: 'genres' }] },
      },
    },
  ],
};

it('joins Kitsu resources by type and ID, and paginates independently of the calendar', async () => {
  const api = new Kitsu();
  api.profile = { id: '7' };
  api.axios.get = vi
    .fn()
    .mockResolvedValueOnce({ data: { ...kitsuPage, links: { next: 'more' } } })
    .mockResolvedValue({ data: kitsuPage });
  const [anime] = await api.getAnimes('user', 'on-hold');
  expect(anime).toMatchObject({
    id: 21,
    mediaId: '12',
    title: 'One Piece',
    type: 'tv',
    genres: ['comedy'],
    status: 'on-hold',
    watchStartDate: '2024-01-02',
    nextEpisode: 5,
    airingStatus: 'currently airing',
  });
  expect(api.axios.defaults.headers.Accept).toBe('application/vnd.api+json');
  expect(api.axios.get.mock.calls[0][1].params).toMatchObject({ 'filter[status]': 'on_hold', 'filter[userId]': '7' });
  expect((await api.calendarLists()).on_hold[0].id).toBe(21);
  await api.getAnimes('user', 'on-hold', true);
  expect(api.axios.get.mock.calls[2][1].params['page[offset]']).toBe(100);
});

it('uses Kitsu self after login, and never stores the email or password', async () => {
  const api = new Kitsu();
  api.axios.post = vi.fn().mockResolvedValue({ data: { access_token: 'fixture', expires_in: 2592000 } });
  api.axios.get = vi.fn().mockResolvedValue({ data: { data: [{ id: '7', attributes: { slug: 'owner' } }] } });
  expect((await api.auth('private@example.com', 'password')).username).toBe('owner');
  expect(api.axios.get.mock.calls[0][1].params['filter[self]']).toBe(true);
  expect(JSON.stringify(LocalStorage.set.mock.calls)).not.toMatch(/private|password/);
  expect(api.getUserProfileUrl('owner')).toBe('https://kitsu.app/users/owner');
});

it('creates, updates and removes Kitsu entries using the correct resource IDs', async () => {
  const api = new Kitsu();
  api.profile = { id: '7' };
  api.setAuthInfo(credentials());
  api.catalogue.animeDetails = async () => ({ id: 21, num_episodes: 5 });
  api.axios.get = vi
    .fn()
    .mockResolvedValueOnce({
      data: { data: [{}], included: [{ id: '12', type: 'anime', attributes: { episodeCount: 6 } }] },
    })
    .mockResolvedValueOnce({ data: { data: [] } });
  const anime = await api.animeDetails(21);
  expect(anime.mediaId).toBe('12');
  expect(anime.num_episodes).toBe(6);
  api.axios.post = vi.fn().mockResolvedValue({ data: { data: kitsuEntry } });
  api.axios.patch = vi.fn().mockResolvedValue({ data: { data: kitsuEntry } });
  api.axios.delete = vi.fn().mockResolvedValue({ status: 204 });
  const result = await api.saveListStatus({ anime, status: 'on_hold', episodes: 4 });
  expect(api.axios.post.mock.calls[0][1].data.relationships).toEqual({
    user: { data: { type: 'users', id: '7' } },
    anime: { data: { type: 'anime', id: '12' } },
  });
  anime.my_list_status = result.data;
  await api.saveListStatus({ anime, status: 'completed', episodes: 6 });
  const [url, body] = api.axios.patch.mock.calls[0];
  expect(url).toBe('/edge/library-entries/321');
  expect(body.data.attributes).toMatchObject({
    progress: 6,
    status: 'completed',
    finishedAt: DateTime.local().toISODate(),
  });
  expect(body.data.attributes.startedAt).toBeUndefined();
  await api.removeFromList(anime.id, result.data.entryId);
  expect(api.axios.delete.mock.calls[0][0]).toBe(url);
});

it('clears personal caches and ignores a late write when switching services with the same username', async () => {
  const state = newState();
  state.username = 'shared';
  state.usernames = { Kitsu: 'shared' };
  state.calendarLists = { lists: {} };
  state.seasons = { winter: {} };
  const ctx = { state, commit: (key, payload) => mutations[key](state, payload), dispatch: vi.fn() };
  state.api.saveListStatus = vi.fn().mockResolvedValue({ ok: true, data: { status: 'watching' } });
  const pending = actions.saveListStatus(ctx, { anime: { id: 21 } });
  await actions.switchTracker(ctx, 'Kitsu');
  expect(await pending).toBeUndefined();
  expect(state.api.name).toBe('Kitsu');
  expect(state.seasons).toEqual({});
  expect(state.calendarLists).toBeNull();
  expect(state.signedIn).toBe(false);
  expect(ctx.dispatch).toHaveBeenCalledExactlyOnceWith('searchUser', 'shared');
  expect(createTracker('unknown').name).toBe('MyAnimeList');
});

it.each(['AniList', 'Kitsu'])(
  'loads the authorized %s identity and clears only that service on logout',
  async (name) => {
    const state = newState();
    const api = createTracker(name);
    mutations.setAPI(state, api);
    state.usernames.MyAnimeList = 'other';
    state.authNeeded = true;
    const ctx = {
      state,
      commit: (key, value) => mutations[key](state, value),
      dispatch: (key, value) => actions[key](ctx, value),
    };
    state.backend.getCalendar = vi.fn().mockResolvedValue({ calendar: {}, airingAnimes: [] });
    api.getProfile = vi.fn().mockResolvedValue({ id: 5, username: 'owner', picture: 'avatar' });
    api.listPage = vi.fn().mockResolvedValue({ items: [], more: false });
    if (name === 'Kitsu') api.token = vi.fn().mockResolvedValue(credentials());
    const login =
      name === 'Kitsu' ? { username: 'private@example.com', password: 'pass' } : { authorization: credentials() };
    expect(await actions.login(ctx, login)).toBe(true);
    expect(api.getProfile).toHaveBeenCalledOnce();
    expect(state).toMatchObject({
      username: 'owner',
      tracker: name,
      picture: 'avatar',
      signedIn: true,
      authNeeded: false,
      userFetched: true,
      usernames: { MyAnimeList: 'other', [name]: 'owner' },
    });
    actions.signOut(ctx);
    expect(LocalStorage.remove).toHaveBeenCalledExactlyOnceWith('auth.' + name);
    expect(state.usernames).toEqual({ MyAnimeList: 'other' });
    expect(state).toMatchObject({ signedIn: false, userFetched: false, username: '', tracker: name });
    expect(state.api.accessToken).toBeUndefined();
  },
);

it('does not save credentials when the Kitsu token cannot be linked to a profile', async () => {
  const api = new Kitsu();
  api.token = vi.fn().mockResolvedValue(credentials());
  api.axios.get = vi.fn().mockResolvedValue({ data: { data: [] } });
  await expect(api.auth('private@example.com', 'pass')).rejects.toThrow('Profile unavailable');
  expect(api.accessToken).toBeUndefined();
  expect(LocalStorage.set).not.toHaveBeenCalled();
});

it('links a guest catalogue result to AniList using the mapped ID', async () => {
  const api = new AniList();
  api.catalogue.animeDetails = async () => ({ id: 30694, title: 'Dragon Ball Super' });
  api.query = vi.fn().mockResolvedValue({ Page: { media: [{ id: 21175 }] } });
  const anime = await api.animeDetails('30694');
  expect(api.query.mock.calls[0][1]).toEqual({ id: 30694 });
  expect(api.animeUrl(anime)).toBe('https://anilist.co/anime/21175');
});

it('links a guest catalogue result to Kitsu without requesting a user library', async () => {
  const api = new Kitsu();
  api.catalogue.animeDetails = async () => ({ id: 21, title: 'One Piece' });
  api.axios.get = vi.fn().mockResolvedValue({
    data: { data: [{}], included: [{ id: '12', type: 'anime' }] },
  });
  const anime = await api.animeDetails('21');
  expect(api.axios.get).toHaveBeenCalledOnce();
  expect(api.animeUrl(anime)).toBe('https://kitsu.app/anime/12');
});

it.each([
  ['AniList', 'https://anilist.co/anime/21175', 21175],
  ['Kitsu', 'https://kitsu.app/anime/10879', '10879'],
])('uses the same %s URL from an episode and its public profile details', async (name, url, mediaId) => {
  const api = createTracker(name);
  api.profile = { id: 7 };
  const entry = { id: 30694, mediaId, status: 'watching', progress: 5 };
  api.allEntries = vi.fn().mockResolvedValue([entry]);
  api.catalogue.animeDetails = async () => ({ id: entry.id });
  api.lookup = vi.fn();
  const anime = await api.animeDetails(entry.id);
  expect(api.animeUrl(entry)).toBe(url);
  expect(api.animeUrl(anime)).toBe(url);
  expect(anime.my_list_status.num_episodes_watched).toBe(5);
  expect(api.lookup).not.toHaveBeenCalled();
});

it.each([
  ['AniList', 'https://anilist.co/search/anime?search=A%20%26%20B'],
  ['Kitsu', 'https://kitsu.app/anime?text=A%20%26%20B'],
])('searches %s by title when there is no unique link', async (name, url) => {
  const api = createTracker(name);
  api.catalogue.animeDetails = async () => ({ id: 21, title: 'A & B' });
  api.lookup = vi.fn().mockResolvedValue(undefined);
  const anime = await api.animeDetails(21);
  expect(anime.unlinked).toBe(true);
  expect(api.animeUrl(anime)).toBe(url);
});
