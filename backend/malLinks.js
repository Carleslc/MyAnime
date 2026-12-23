const { client } = require('./mal.json');

// AniList numbers this arc separately. MAL includes it in the parent series.
const seriesLinks = new Map([[155723, 41409]]); // Wushen Zhuzai: Da Wei Pian

function normalize(title) {
  return title
    ?.normalize('NFKC')
    .toLowerCase()
    .replace(/\b(\d+)(?:st|nd|rd|th) season\b/g, 'season $1')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function match(media, candidates) {
  const names = new Set(Object.values(media.title).map(normalize).filter(Boolean));
  const matches = candidates.filter(({ title, alternative_titles: alt, start_date: start }) => {
    if (start && media.startDate?.year && Number(start.slice(0, 4)) !== media.startDate.year) return false;
    return [title, alt?.ja, alt?.en, ...(alt?.synonyms || [])].some((name) => names.has(normalize(name)));
  });
  return matches.length === 1 ? matches[0].id : null;
}

async function searchMal(media, signal) {
  const params = new URLSearchParams({
    q: (media.title.romaji || media.title.english).slice(0, 64),
    fields: 'alternative_titles,start_date',
    limit: 10,
  });
  // Only resolve entries already in the calendar. Do not change the app's public search defaults.
  if (media.isAdult) params.set('nsfw', 'true');
  const response = await fetch('https://api.myanimelist.net/v2/anime?' + params, {
    headers: { 'X-MAL-Client-ID': client },
    signal,
  });
  if (!response.ok) return [];
  return (await response.json()).data.map(({ node }) => node);
}

async function resolveMissingIds(entries, mediaById, search = searchMal) {
  if (!mediaById.size) return;
  const matches = new Map();
  const signal = AbortSignal.timeout(2500);
  const pending = [...mediaById.values()].filter((media) => !seriesLinks.has(media.id));
  // Schedules arrive in chronological order. Resolve upcoming titles before older entries.
  async function worker() {
    while (pending.length && !signal.aborted) {
      const media = pending.pop();
      try {
        matches.set(media.id, match(media, await search(media, signal)));
      } catch {
        // A slow or failed lookup must not block other titles or the calendar.
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  for (const entry of entries) {
    if (entry.malId || !entry.aniListId) continue;
    if (seriesLinks.has(entry.aniListId)) entry.seriesMalId = seriesLinks.get(entry.aniListId);
    else entry.malId = matches.get(entry.aniListId) || null;
  }
}

// AniList can label MAL Erotica titles as Ecchi. Check the season once per
// calendar refresh instead of hiding every Ecchi title or fetching each show.
async function adultIds(from, to, request = fetch) {
  function season(time) {
    const japan = new Date((time + 9 * 3600) * 1000);
    const quarter = Math.floor(japan.getUTCMonth() / 3);
    return japan.getUTCFullYear() + '/' + ['winter', 'spring', 'summer', 'fall'][quarter];
  }
  const ids = new Set();
  const signal = AbortSignal.timeout(3500);
  const seasons = new Set([season(from), season(to)]);
  await Promise.all([...seasons].map(async (key) => {
    try {
      const url = new URL('https://api.myanimelist.net/v2/anime/season/' + key);
      const limit = 500;
      for (let offset = 0; ; offset += limit) {
        url.search = new URLSearchParams({ nsfw: true, fields: 'genres,rating', limit, offset });
        const response = await request(url, { headers: { 'X-MAL-Client-ID': client }, signal });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const { data, paging } = await response.json();
        for (const { node } of data) {
          if (node.rating === 'rx' || node.genres?.some(({ name }) => name === 'Erotica' || name === 'Hentai')) {
            ids.add(node.id);
          }
        }
        if (!paging?.next || !data.length) break;
      }
    } catch (error) {
      console.warn('Using AniList ratings for ' + key, error.message);
    }
  }));
  return ids;
}

module.exports = { resolveMissingIds, adultIds };
