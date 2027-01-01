import { expect, it, vi } from 'vitest';
import es from '@/i18n/es';
import en from '@/i18n/en';
import { MyAnimeList } from '@/api/MyAnimeList';
import { animeFacts, listChanges, relatedAnime, relationTypes, validProgress, watchOrderUrl } from '@/model/catalogue';
import { streamingPlatforms } from '@/model/platforms';
import actions from '@/store/store/actions';
import mutations from '@/store/store/mutations';

vi.mock('quasar', () => ({ LocalStorage: { getItem: () => null }, openURL: vi.fn() }));
vi.mock('@/boot/i18n', () => ({ browserLanguage: 'en', i18n: { locale: { value: 'en' }, t: (key) => key } }));

const today = '2026-12-21';
const anime = { id: 21, title: 'One Piece', num_episodes: 12 };

it.each([
  [es, 'Por confirmar'],
  [en, 'To be announced'],
])('localizes a pending format from MAL', (messages, label) => {
  const translate = (key) => messages.catalogue[key.split('.')[1]];
  expect(animeFacts({ id: 65513, media_type: 'unknown' }, translate).format).toBe(label);
});

it.each(['movie', 'ova', 'special'])('shows a single date and no episode count for a one-off %s', (media_type) => {
  const release = {
    media_type, num_episodes: 1, start_date: '2027-08-06', end_date: '2027-08-06', average_episode_duration: 5400,
  };
  const facts = animeFacts(release, (key) => ({ movie: 'Película', special: 'Especial' })[key], 'es');
  expect(facts.dates).toBe('6 ago 2027');
  expect(facts.duration).toBe('90 min');
  expect(facts.format).toBe({ movie: 'Película', ova: 'OVA', special: 'Especial' }[media_type]);
});

it('preserves episode counts, lengths and distinct broadcast dates on series', () => {
  const series = {
    ...anime, media_type: 'tv', start_date: '2026-10-07', end_date: '2026-12-30', average_episode_duration: 1440,
  };
  const facts = animeFacts(series, (key) => key, 'es');
  expect(Object.keys(facts)).toEqual(['format', 'episodeCount', 'dates', 'episodeDuration']);
  expect(facts).toEqual({
    format: 'TV',
    episodeCount: 12,
    episodeDuration: '24 min',
    dates: '7 oct 2026 – 30 dic 2026',
  });
});

it('searches without requiring a list entry and keeps pagination separate from the lists', async () => {
  const api = new MyAnimeList();
  api.axios.get = vi.fn().mockResolvedValue({ data: { data: [{ node: anime }], paging: { next: 'more' } } });
  expect(await api.searchAnime('One Piece', 24)).toEqual({ items: [anime], more: true });
  expect(api.axios.get).toHaveBeenCalledWith(
    '/v2/anime',
    expect.objectContaining({
      params: expect.objectContaining({
        q: 'One Piece',
        nsfw: true,
        offset: 24,
        limit: 24,
        fields: expect.stringMatching(/rating,genres,.*my_list_status/),
      }),
    }),
  );
  expect(api.offsets).toEqual({});
});

it('reads details including personal status and rejects a different anime', async () => {
  const api = new MyAnimeList();
  api.axios.get = vi.fn().mockResolvedValue({ data: anime });
  expect(await api.animeDetails('21')).toEqual(anime);
  expect(api.axios.get.mock.calls[0][0]).toBe('/v2/anime/21');
  expect(api.axios.get.mock.calls[0][1].params.fields).toContain('my_list_status');
  expect(api.axios.get.mock.calls[0][1].params.fields).toContain('related_anime');
  await expect(api.animeDetails('22')).rejects.toThrow();
});

it('adds a new series to Watching without marking an episode as watched', () => {
  expect(listChanges(anime, 'watching', 0, today)).toEqual({ status: 'watching', start_date: today });
  expect(listChanges(anime, 'plan_to_watch', 0, today)).toEqual({ status: 'plan_to_watch' });
});

it('preserves personal dates and episode progress when only the status changes', async () => {
  const api = new MyAnimeList();
  api.authenticated = vi.fn();
  api.axios.put = vi.fn().mockResolvedValue({ data: { status: 'watching' } });
  const current = { status: 'on_hold', num_episodes_watched: 3, start_date: '2025-11-12', finish_date: '2026-01-03' };
  await api.saveListStatus({ anime: { ...anime, my_list_status: current }, status: 'watching', episodes: 3 });
  expect(api.axios.put.mock.calls[0].slice(0, 2)).toEqual(['/v2/anime/21/my_list_status', 'status=watching']);
  expect(listChanges({ ...anime, my_list_status: current }, 'completed', 12, today)).toEqual({
    status: 'completed',
    num_watched_episodes: 12,
  });
});

it('completes a film with both dates and supports unknown episode totals', () => {
  expect(listChanges({ ...anime, num_episodes: 1 }, 'completed', 1, today)).toEqual({
    status: 'completed',
    num_watched_episodes: 1,
    start_date: today,
    finish_date: today,
  });
  expect(validProgress('watching', 101, 0)).toBe(true);
});

it.each([
  ['invalid', 2],
  ['on_hold', -1],
  ['watching', 1.5],
  ['watching', 12],
  ['completed', 13],
  ['completed', 10],
])('rejects invalid progress for %s with %i episodes', (status, count) => {
  expect(() => listChanges(anime, status, count, today)).toThrow();
});

it('only refreshes the current list and search status after a confirmed save', async () => {
  const api = { saveListStatus: vi.fn().mockResolvedValue({ ok: false }), resetOffsets: vi.fn() };
  const state = {
    api,
    loading: 0,
    username: 'sample',
    catalogue: { items: [{ ...anime }] },
    animes: { watching: [anime] },
  };
  const ctx = { state, commit: (key, payload) => mutations[key](state, payload), dispatch: vi.fn() };
  const changes = { anime, status: 'dropped', episodes: 3 };
  await actions.saveListStatus(ctx, changes);
  expect(state.animes.watching).toEqual([anime]);
  expect(ctx.dispatch).not.toHaveBeenCalled();
  const update = { status: 'dropped', num_episodes_watched: 3 };
  api.saveListStatus.mockResolvedValue({ ok: true, data: update });
  expect(await actions.saveListStatus(ctx, changes)).toEqual(update);
  expect(state.catalogue.items[0].my_list_status).toEqual(update);
  expect(state.animes.watching).toEqual([]);
  expect(api.resetOffsets).toHaveBeenCalledOnce();
  expect(ctx.dispatch).toHaveBeenCalledWith('fetchAnimes');
  expect(state.loading).toBe(0);
});

it('loads every tracking list page without moving the grid offsets', async () => {
  const api = new MyAnimeList();
  api.authenticated = vi.fn();
  api.catalogue = vi.fn(async (path, { status, offset }) => {
    expect(path).toBe('/users/@me/animelist');
    const more = status === 'on_hold' && !offset;
    return { data: [{ node: { ...anime, id: offset + 1 } }], paging: more ? { next: 'more' } : {} };
  });
  const lists = await api.calendarLists();
  expect(Object.keys(lists)).toEqual(['watching', 'on_hold', 'plan_to_watch']);
  expect(lists.on_hold[1]).toMatchObject({ id: 2, status: 'on_hold' });
  expect(api.offsets).toEqual({});
});

it('orders related anime by relation and date, with no duplicates, self links or minor relations', () => {
  const link = (id, relation_type, start_date) => ({ node: { id, start_date }, relation_type });
  const related = relatedAnime({
    id: 2,
    related_anime: [
      link(8, 'summary'),
      link(7, 'side_story'),
      link(6, 'side_story', '2027'),
      link(5, 'side_story', '2026-04-01'),
      link(3, 'sequel'),
      link(4, 'other'),
      link(9, 'character'),
      link(2, 'sequel'),
      link(3, 'summary'),
      link(1, 'prequel'),
      link(1, 'prequel'),
    ],
  });
  expect(related.map(({ node }) => node.id)).toEqual([1, 3, 5, 6, 7, 8]);
  expect(related[1].relation_type).toBe('sequel');
  expect(relatedAnime(anime)).toEqual([]);
});

it('hides related R18+ titles unless the preference is on', () => {
  const related_anime = [
    { node: { id: 3, rating: 'rx' }, relation_type: 'spin_off' },
    { node: { id: 4, genres: [{ name: 'Hentai' }] }, relation_type: 'sequel' },
    { node: { id: 5, rating: 'r' }, relation_type: 'sequel' },
  ];
  const ids = (showRx) => relatedAnime({ id: 2, related_anime }, showRx).map(({ node }) => node.id);
  expect(ids(false)).toEqual([5]);
  expect(ids(true)).toEqual([4, 5, 3]);
});

it.each([es, en])('translates every relation shown', ({ catalogue }) => {
  for (const type of relationTypes) expect(catalogue[type]).toBeTruthy();
});

it('lists each enabled streaming platform once over HTTPS', () => {
  const link = (site, fields) => ({ site, url: 'http://example.com/' + site, type: 'STREAMING', ...fields });
  const platforms = streamingPlatforms([
    link('Crunchyroll', { color: '#F88B24' }),
    link('Crunchyroll', { url: 'https://example.com/dub' }),
    link('Official Site', { type: 'INFO' }),
    link('Hulu', { isDisabled: true }),
    link('Netflix', { url: 'javascript:0' }),
    link('Amazon Prime Video'),
  ]);
  expect(platforms.map(({ name }) => name)).toEqual(['Crunchyroll', 'Prime Video']);
  expect(platforms[0]).toMatchObject({ url: 'https://example.com/Crunchyroll', color: '#F88B24' });
  expect(streamingPlatforms(null)).toEqual([]);
});

it('links the watch order by MAL ID', () => {
  expect(watchOrderUrl({ id: 10087 })).toBe('https://chiaki.site/?/tools/watch_order/id/10087');
});

it('deletes the authenticated list entry and clears badges only after MAL confirms it', async () => {
  const api = new MyAnimeList();
  api.authenticated = vi.fn();
  api.axios.delete = vi.fn().mockResolvedValue({ status: 204 });
  const item = () => ({ ...anime, my_list_status: { status: 'watching' } });
  const state = {
    api, username: 'test', loading: 0, catalogue: { items: [item()] }, calendarLists: {},
    seasons: { winter: { items: [item()] } }, animes: { watching: [item()] },
  };
  const ctx = { state, commit: (key, payload) => mutations[key](state, payload), dispatch: vi.fn() };
  vi.spyOn(api, 'removeFromList').mockResolvedValueOnce({ ok: false });
  expect(await actions.removeFromList(ctx, anime.id)).toBe(false);
  expect(state.catalogue.items[0].my_list_status.status).toBe('watching');
  expect(await actions.removeFromList(ctx, anime.id)).toBe(true);
  expect(api.authenticated).toHaveBeenCalledOnce();
  expect(api.axios.delete).toHaveBeenCalledWith('/v2/anime/21/my_list_status');
  expect(state.catalogue.items[0].my_list_status).toBeUndefined();
  expect(state.seasons.winter.items[0].my_list_status).toBeUndefined();
  expect(state.calendarLists).toBeNull();
  expect(state.animes.watching).toEqual([]);
  expect(ctx.dispatch).toHaveBeenCalledExactlyOnceWith('fetchAnimes');
});
