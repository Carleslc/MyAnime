import en from '@/i18n/en';

export const animeTypes = ['tv', 'movie', 'special', 'ova', 'ona', 'music', 'pv', 'cm'];

// MAL supplies English genre names. Keep the same lowercase values as saved filters.
export const genreKeys = new Map(Object.entries(en.genres).map(([key, name]) => [name.toLowerCase(), key]));

export function normalizeType(type) {
  if (type === 'tv_special') return 'special';
  if (type === 'tv_short') return 'tv';
  return type || 'unknown';
}

export function hasGenreFilter({ genreFilter }) {
  return genreFilter.length > 0 && genreFilter.length < genreKeys.size;
}

export function matchesFilters(filters, anime) {
  const { typeFilter, genreFilter } = filters;
  const type = normalizeType(anime.media_type || anime.type);
  if (!typeFilter.includes(type) && typeFilter.length !== animeTypes.length) return false;
  if (!hasGenreFilter(filters)) return true;
  return Boolean(anime.genres?.some((item) => genreFilter.includes((item.name || item).toLowerCase())));
}
