import { expect, it } from 'vitest';
import { animeTypes, availableGenres, genreKeys, hasGenreFilter, matchesFilters, visibleRating } from '@/model/filters';
import { scheduleLinks } from '@/model/schedule';
import es from '@/i18n/es';

it('keeps the same type order and translated genre choices regardless of season', () => {
  expect(animeTypes).toEqual(['tv', 'movie', 'special', 'ova', 'ona', 'music', 'pv', 'cm']);
  for (const key of genreKeys.values()) expect(es.genres[key]).toBeTruthy();
  expect(genreKeys.get('reincarnation')).toBe('reincarnation');
  expect(genreKeys.get('idols (female)')).toBe('idolsFemale');
  expect(genreKeys.get('sci-fi')).toBe('scifi');
});

it('matches any selected genre and any selected type across data sources', () => {
  const filters = { typeFilter: ['special', 'tv'], genreFilter: ['action', 'sci-fi'] };
  expect(matchesFilters(filters, { type: 'tv', genres: ['action', 'sci-fi'] })).toBe(true);
  expect(matchesFilters(filters, { type: 'tv_short', genres: ['Action', 'Sci-Fi'] })).toBe(true);
  const anime = { media_type: 'tv_special', genres: [{ name: 'Action' }, { name: 'Sci-Fi' }] };
  expect(matchesFilters(filters, anime)).toBe(true);
  expect(matchesFilters(filters, { ...anime, media_type: 'music' })).toBe(false);
  expect(matchesFilters(filters, { ...anime, genres: [{ name: 'Action' }] })).toBe(true);
  expect(matchesFilters(filters, { ...anime, genres: ['Adventure'] })).toBe(false);
  expect(matchesFilters(filters, { type: 'tv' })).toBe(false);
  expect(matchesFilters({ typeFilter: animeTypes, genreFilter: [] }, {})).toBe(true);
  expect(matchesFilters({ typeFilter: [], genreFilter: [] }, anime)).toBe(false);
});

it('accepts broad selections and treats all genres as unrestricted even without metadata', () => {
  const all = [...genreKeys.keys()];
  const filters = { typeFilter: animeTypes, genreFilter: all.filter((genre) => genre !== 'hentai') };
  expect(matchesFilters(filters, { genres: ['Drama'] })).toBe(true);
  expect(matchesFilters({ ...filters, genreFilter: all }, {})).toBe(true);
});

it('uses MAL metadata for tracked or seasonal anime, then falls back to AniList', () => {
  const season = [{ id: 2, media_type: 'tv', genres: [{ name: 'Isekai' }] }];
  const lists = { watching: [{ id: 1, title: 'One', type: 'tv', genres: ['detective'], status: 'watching' }] };
  const lookup = scheduleLinks(lists, () => undefined, season);
  const entry = { title: 'One', type: 'tv_short', genres: ['Action'] };
  expect(lookup(entry)).toMatchObject({ type: 'tv', genres: ['detective'], status: 'watching' });
  expect(lookup({ ...entry, malId: 2 })).toMatchObject({ type: 'tv', genres: season[0].genres });
  expect(lookup({ ...entry, malId: 3 })).toMatchObject(entry);
});

it('keeps R18+ independent from genre matches and recognises each data source', () => {
  const filters = { typeFilter: animeTypes, genreFilter: ['action'] };
  for (const anime of [
    { rating: 'rx', genres: [{ name: 'Action' }] },
    { isAdult: true, genres: ['Action'] },
    { genres: ['action', 'hentai'] },
    { rating: 'r+', genres: ['action', 'erotica'] },
    { genres: [{ name: 'Action' }, { name: 'Erotica' }] },
    { genres: [{ name: 'Hentai' }, { name: 'Action' }] },
  ]) {
    expect(visibleRating(anime)).toBe(false);
    expect(matchesFilters(filters, anime)).toBe(false);
    expect(matchesFilters({ ...filters, showRx: true }, anime)).toBe(true);
  }
  expect(visibleRating({ rating: 'r+', genres: ['Ecchi'] })).toBe(true);
  expect(visibleRating({ rating: 'rx' })).toBe(false);
  expect(visibleRating({ isAdult: true })).toBe(false);
});

it('treats every available genre as unrestricted with R18+ on or off', () => {
  for (const showRx of [true, false]) {
    const genreFilter = [...availableGenres(showRx).keys()];
    expect(genreFilter.includes('hentai')).toBe(showRx);
    expect(genreFilter.includes('erotica')).toBe(showRx);
    expect(hasGenreFilter({ genreFilter, showRx })).toBe(false);
    expect(hasGenreFilter({ genreFilter: genreFilter.slice(1), showRx })).toBe(true);
  }
});

it('carries MAL ratings from list and season matches into weekly filtering', () => {
  const lookup = scheduleLinks({ watching: [{ id: 1, title: 'A', rating: 'rx' }] }, () => null, [
    { id: 2, rating: 'rx' },
  ]);
  for (const malId of [1, 2]) expect(visibleRating(lookup({ malId }))).toBe(false);
});
