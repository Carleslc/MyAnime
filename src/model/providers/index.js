import { openURL } from 'quasar';
import AniList from '@/api/AniList';
import MALSync from '@/api/MALSync';

// Estimated hours after broadcast for tracking cards. See README for the sources.
// resolve builds a direct link from the lookup result, or returns nothing to open episodeUrl instead.
function provider(label, host, icon, path, { language, offset = 0, official, resolve, lookup } = {}) {
  const findSite = lookup || (({ anime, title }) => MALSync.getAnimeSite(label, anime.id, title));
  const url = `https://${host}/`;
  const value = {
    url,
    language,
    icon: icon === 'mal.png' ? '/mal.png' : `/icons/${icon}`,
    offset,
    official,
    episodeUrl: (args) => new URL(path(args), url).href,
  };
  if (resolve) {
    value.open = async (args) => {
      const site = Number.isInteger(args.anime.id) ? await findSite(args) : null;
      openURL(resolve(site, args) || value.episodeUrl(args));
    };
  }
  return Object.freeze({ label, value: Object.freeze(value) });
}

function slug(title) {
  return title
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .trim()
    .replace(/[ -]+/g, '-');
}

const search =
  (prefix) =>
  ({ title }) =>
    prefix + encodeURIComponent(title);

function searches(language) {
  const es = language === 'es';
  const query = ({ anime, title, episode }) => {
    const number = anime.hasManyEpisodes || episode > 1 ? ` ${es ? 'episodio' : 'episode'} ${episode}` : '';
    return encodeURIComponent(`${title}${number} ${es ? 'español' : 'english'}`);
  };
  return [
    provider('JustWatch', 'www.justwatch.com', 'justwatch.ico', search(es ? 'es/buscar?q=' : 'us/search?q='), {
      language,
    }),
    provider('YouTube', 'www.youtube.com', 'youtube.png', (args) => `results?search_query=${query(args)}`, {
      language,
    }),
    provider('Google', 'www.google.com', 'google.ico', (args) => `search?q=${query(args)}`, { language }),
    provider(
      es ? 'Voy a tener suerte' : "I'm feeling ducky",
      'duckduckgo.com',
      'duckduckgo.ico',
      (args) => `?q=!ducky+${query(args)}`,
      { language },
    ),
  ];
}

export const providers = Object.freeze([
  provider(
    'MyAnimeList',
    'myanimelist.net',
    'mal.png',
    ({ anime, episode, title }) => Number.isInteger(anime.id)
      ? `anime/${anime.id}/-/episode/${episode}`
      : 'anime.php?q=' + encodeURIComponent(title),
  ),
  provider('Crunchyroll', 'www.crunchyroll.com', 'crunchyroll.png', search('search?q='), {
    offset: 1,
    official: true,
    resolve: (site) =>
      /^https:\/\/(www\.)?crunchyroll\.com\/(?:[a-z-]+\/)?(?:series|watch)\//i.test(site?.url) && site.url,
  }),
  provider('Netflix', 'www.netflix.com', 'netflix.ico', search('search?q='), {
    official: true,
    resolve: (site) => /^https:\/\/www\.netflix\.com\/title\/\d+/.test(site?.url) && site.url,
  }),
  provider('Prime Video', 'www.primevideo.com', 'primevideo.png', search('search?phrase='), { official: true }),
  provider('jkanime', 'jkanime.net', 'jkanime.ico', ({ title, episode }) => `${slug(title)}/${episode}/`, {
    language: 'es',
    offset: 3,
  }),
  provider(
    'TioAnime',
    'tioanime.com',
    'tioanime.png',
    ({ title, episode }) => `ver/${title === 'One Piece' ? 'one-piece-tv' : slug(title)}-${episode}`,
    { language: 'es', offset: 2 },
  ),
  provider('AnimeAV1', 'animeav1.com', 'animeav1.png', ({ title, episode }) => `media/${slug(title)}/${episode}`, {
    language: 'es',
    offset: 2,
  }),
  provider(
    'MonosChinos',
    'monoschinos.st',
    'monoschinos.ico',
    ({ title, episode }) => `ver/${slug(title)}-${episode}`,
    { language: 'es', offset: 2 },
  ),
  provider('Animegg', 'www.animegg.org', 'animegg.png', ({ title, episode }) => `${slug(title)}-episode-${episode}`, {
    language: 'en',
  }),
  // Saved preferences use the label. Keep this distinct from the defunct Animeflix.live.
  provider('Animeflix.app', 'animeflix.app', 'animeflix-app.png', search('search/?q='), { language: 'en' }),
  provider('AnimeHeaven', 'animeheaven.me', 'animeheaven.png', search('search.php?s='), { language: 'en', offset: 1 }),
  provider('AniZone', 'anizone.to', 'anizone.png', search('anime?search='), { language: 'en' }),
  provider(
    'animepahe',
    'animepahe.pw',
    'animepahe.png',
    ({ title }) => `https://www.google.com/search?q=site%3Aanimepahe.pw+${encodeURIComponent(title)}`,
    {
      language: 'en',
      offset: 2,
      resolve: (site) => /^\d+$/.test(site?.id) && `https://animepahe.pw/a/${site.id}`,
    },
  ),
  provider('Aniyan', 'aniyan.to', 'aniyan.png', search('search?keyword='), { language: 'en' }),
  provider('Gotaku', 'gotaku.to', 'gotaku.png', search('browse?q='), { language: 'en' }),
  // This domain redirects to the current one and keeps the search.
  provider('Miruro', 'miruro.moe', 'miruro.png', search('search?query='), { language: 'en' }),
  provider('Anidap', 'anidap.lol', 'anidap.png', search('search?q='), {
    language: 'en',
    lookup: ({ anime }) => AniList.getMedia(anime.id),
    resolve: (media, { episode }) => media && `https://anidap.lol/watch?id=${media.id}&ep=${episode}`,
  }),
  ...searches('es'),
  ...searches('en'),
]);

// The first option has a stable identity in saved selections and drag order.
// Its presentation and destination follow the current tracking account.
export function trackingProvider(api) {
  if (api.name === providers[0].label) return providers[0];
  return Object.freeze({
    label: api.name,
    tracking: true,
    value: Object.freeze({
      url: api.homeUrl,
      icon: api.image,
      offset: 0,
      episodeUrl: ({ anime }) => api.animeUrl(anime),
    }),
  });
}

export function savedProvider(option) {
  return option.tracking ? providers[0] : option;
}

export function providersFor(language, order) {
  const available = providers.filter(({ value }) => !value.language || value.language === language);
  if (!Array.isArray(order)) return available;

  // Ignore retired entries and append new providers in catalogue order.
  const remaining = new Map(available.map((option) => [option.label, option]));
  const sorted = [];
  for (const label of order) {
    if (remaining.has(label)) {
      sorted.push(remaining.get(label));
      remaining.delete(label);
    }
  }
  return sorted.concat([...remaining.values()]);
}

export function restoreProviders(saved, byLanguage, language) {
  const restored = byLanguage ? { en: providers[0], es: providers[0] } : {};
  for (const [key, label] of Object.entries(saved)) {
    const locale = byLanguage ? key : language;
    const match = providersFor(locale).find((p) => p.label === label);
    // Keep an explicit per-series choice even if the viewer switched languages.
    const option = match || (!byLanguage && providers.find((p) => p.label === label));
    if (option) restored[key] = option;
  }
  return restored;
}
