import { expect, it, vi } from 'vitest';
import { animeTypes, matchesFilters } from '@/model/filters';
import { MyAnimeList } from '@/api/MyAnimeList';
import { upcomingSeasons, premiereDate, seasonalGroups } from '@/model/seasons';
import mutations from '@/store/store/mutations';

vi.mock('quasar', () => ({ LocalStorage: { getItem: () => null }, openURL: vi.fn() }));
vi.mock('@/boot/i18n', () => ({ browserLanguage: 'en', i18n: { locale: { value: 'en' }, t: (key) => key } }));

const winter = { name: 'winter', year: 2027, key: '2027-winter' };

it('rolls seasons over at the start of the Japanese quarter', () => {
  const keys = (value) => upcomingSeasons(Date.parse(value)).map((season) => season.key);
  expect(keys('2026-12-31T14:59:59Z')).toEqual(['2026-fall', '2027-winter', '2027-spring', '2027-summer']);
  expect(keys('2026-12-31T15:00:00Z')).toEqual(['2027-winter', '2027-spring', '2027-summer', '2027-fall']);
});

it('does not imply a release day for partial or missing dates', () => {
  expect(premiereDate('2027-01-08', 'en')).toBe('Jan 8, 2027');
  expect(premiereDate('2027-01', 'es')).toBe('enero de 2027');
  expect(premiereDate('2027', 'es')).toBe('2027');
  expect(premiereDate(undefined, 'es')).toBe('');
  expect(premiereDate('2027-02-31', 'en')).toBe('');
});

it('orders premieres, preserves ties, groups continuations and filters by format', () => {
  const releases = [undefined, '2027-02', '2027-01-31', '2027-01', '2027-02-01', '2027-01-31'].map(
    (start_date, id) => ({
      id,
      start_date,
      status: 'not_yet_aired',
      media_type: 'tv',
    }),
  );
  const movie = { id: 8, status: 'finished_airing', media_type: 'movie' };
  const returning = { id: 9, status: 'currently_airing', start_season: { season: 'winter', year: 2026 } };
  const newShow = { id: 10, status: 'currently_airing', start_season: { season: 'winter', year: 2027 } };
  const items = [movie, returning, newShow, ...releases];
  const groups = seasonalGroups(items, winter);
  expect(groups.map(([key]) => key)).toEqual(['upcoming', 'airing', 'finished', 'continuing']);
  expect(groups[0][1].map((item) => item.id)).toEqual([2, 5, 3, 4, 1, 0]);
  expect(groups[1][1]).toEqual([newShow]);
  expect(groups[3][1]).toEqual([returning]);
  expect(seasonalGroups(items.filter((item) => matchesFilters({ typeFilter: ['movie'], genreFilter: [] }, item)), winter)).toEqual([['finished', [movie]]]);
});

it('queries only the requested MAL season and deduplicates entries across pages', async () => {
  const api = new MyAnimeList();
  api.catalogue = vi
    .fn()
    .mockResolvedValueOnce({ data: [{ node: { id: 1 } }, { node: { id: 2 } }], paging: { next: 'more' } })
    .mockResolvedValueOnce({ data: [{ node: { id: 2 } }, { node: { id: 3 } }] });
  expect(await api.seasonAnime(winter)).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
  expect(api.catalogue).toHaveBeenNthCalledWith(
    2,
    '/anime/season/2027/winter',
    expect.objectContaining({ offset: 2, fields: expect.stringContaining('my_list_status') }),
  );
});

it('distinguishes unannounced seasons from service errors', async () => {
  const api = new MyAnimeList();
  api.catalogue = vi
    .fn()
    .mockRejectedValueOnce({ response: { status: 404, data: { error: 'not_found' } } })
    .mockRejectedValueOnce(new Error('offline'));
  expect(await api.seasonAnime(winter)).toEqual([]);
  await expect(api.seasonAnime(winter)).rejects.toThrow('offline');
});

it('updates cached list status after an edit and drops seasonal results when changing user', () => {
  const state = { seasons: {}, userFetched: true };
  mutations.setSeason(state, { key: winter.key, items: [{ id: 21 }] });
  mutations.updateCatalogue(state, { id: 21, update: { status: 'plan_to_watch' } });
  expect(state.seasons[winter.key].items[0].my_list_status.status).toBe('plan_to_watch');
  mutations.setUserFetched(state, false);
  mutations.setUserFetched(state, true);
  expect(state.seasons[winter.key]).toBeDefined();
  mutations.setUsername(state, 'other');
  expect(state.seasons).toEqual({});
});

it('combines the format filter with the same three tracking lists as the weekly calendar', () => {
  const items = ['watching', 'on_hold', 'plan_to_watch', 'dropped', 'completed', null].map((status, id) => ({
    id,
    status: 'not_yet_aired',
    media_type: id === 2 ? 'movie' : 'tv',
    my_list_status: status ? { status } : undefined,
  }));
  const filtered = (typeFilter) => items.filter((item) => matchesFilters({ typeFilter, genreFilter: [] }, item));
  expect(seasonalGroups(filtered(animeTypes), winter, true)).toEqual([['upcoming', items.slice(0, 3)]]);
  expect(seasonalGroups(filtered(['movie']), winter, true)).toEqual([['upcoming', [items[2]]]]);
  expect(seasonalGroups(filtered(['ova']), winter, true)).toEqual([]);
  expect(seasonalGroups(items, winter)).toEqual([['upcoming', items]]);
});
