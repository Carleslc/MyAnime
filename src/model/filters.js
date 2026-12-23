import en from '@/i18n/en';

export const animeTypes = ['tv', 'movie', 'special', 'ova', 'ona', 'music', 'pv', 'cm'];

// MAL supplies English genre names. Keep the same lowercase values as saved filters.
export const genreKeys = new Map(Object.entries(en.genres).map(([key, name]) => [name.toLowerCase(), key]));

const adultGenres = new Set(['hentai', 'erotica']);
const generalGenres = new Map([...genreKeys].filter(([name]) => !adultGenres.has(name)));

export function availableGenres(showRx) {
  return showRx ? genreKeys : generalGenres;
}

function genreName(item) {
  return (item.name || item).toLowerCase();
}

export function visibleRating(anime, showRx) {
  if (showRx) return true;
  if (anime.isAdult || anime.rating?.toLowerCase() === 'rx') return false;
  return !anime.genres?.some((item) => adultGenres.has(genreName(item)));
}

export function normalizeType(type) {
  if (type === 'tv_special') return 'special';
  if (type === 'tv_short') return 'tv';
  return type || 'unknown';
}

export function hasGenreFilter({ genreFilter, showRx }) {
  return genreFilter.length > 0 && genreFilter.length < availableGenres(showRx).size;
}

export function matchesFilters(filters, anime) {
  const { typeFilter, genreFilter, showRx } = filters;
  if (!visibleRating(anime, showRx)) return false;
  const type = normalizeType(anime.media_type || anime.type);
  if (!typeFilter.includes(type) && typeFilter.length !== animeTypes.length) return false;
  if (!hasGenreFilter(filters)) return true;
  return Boolean(anime.genres?.some((item) => genreFilter.includes(genreName(item))));
}
