const { resolveMissingIds, adultIds } = require('./malLinks');
const { streamingPlatforms } = require('./platforms.mjs');

const HOUR = 3600;
const DAY = 24 * HOUR;
const WINDOW = 8 * DAY;
const CACHE_KEY = 'anime:calendar:anilist:v9';

const query = `
  query Calendar($page: Int!, $from: Int!, $to: Int!) {
    Page(page: $page, perPage: 50) {
      pageInfo { hasNextPage }
      airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
        episode
        airingAt
        media {
          id idMal isAdult format genres startDate { year }
          title { romaji english native }
          coverImage { large }
          externalLinks { site url type isDisabled icon color }
        }
      }
    }
  }`;

async function requestPage(variables) {
  const response = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`AniList HTTP ${response.status}`);
  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(errors[0].message);
  return data?.Page;
}

async function retrieve(now, loadPage = requestPage, search) {
  // Keep the previous week as evidence of released episodes across a skipped broadcast.
  const from = now - WINDOW;
  const to = now + WINDOW;
  const episodes = new Map();
  const unlinked = new Map();
  for (let page = 1; page <= 25; page += 1) {
    const result = await loadPage({ page, from, to });
    if (!Array.isArray(result?.airingSchedules) || typeof result.pageInfo?.hasNextPage !== 'boolean') {
      throw new Error('Invalid AniList page');
    }
    for (const { media, episode, airingAt } of result.airingSchedules) {
      const malId = media?.idMal;
      const title = media?.title?.romaji || media?.title?.english;
      if (
        !title ||
        (malId !== null && (!Number.isInteger(malId) || malId <= 0)) ||
        !Number.isInteger(episode) ||
        episode <= 0 ||
        !Number.isInteger(airingAt) ||
        airingAt <= from ||
        airingAt >= to
      ) {
        continue;
      }

      const series = malId === null ? `title:${media.id || title}` : `mal:${malId}`;
      const key = `${series}:${episode}`;
      const date = new Date(airingAt * 1000).toISOString();
      if (!episodes.has(key) || date < episodes.get(key).date) {
        const entry = { malId, title, episode, date };
        if (!malId && media.id) entry.aniListId = media.id;
        if (media.isAdult) entry.isAdult = true;
        if (media.format) entry.type = media.format.toLowerCase();
        if (Array.isArray(media.genres)) entry.genres = media.genres;
        if (media.coverImage?.large) entry.cover = media.coverImage.large;
        // The card only shows icons. The details page has the links.
        const platforms = streamingPlatforms(media.externalLinks).map(({ name, icon, color }) => ({ name, icon, color }));
        if (platforms.length) entry.platforms = platforms;
        episodes.set(key, entry);
        if (!malId && media.id) unlinked.set(media.id, media);
      }
    }
    if (!result.pageInfo.hasNextPage) {
      const airingAnimes = [...episodes.values()].sort((a, b) => a.date.localeCompare(b.date));
      if (!airingAnimes.length) throw new Error('Empty AniList calendar');
      await resolveMissingIds(airingAnimes, unlinked, search);
      return { airingAnimes };
    }
  }
  throw new Error('AniList pagination limit reached');
}

async function retrieveWithRatings(now, schedule = retrieve, ratings = adultIds) {
  const [calendar, restricted] = await Promise.all([schedule(now), ratings(now - WINDOW, now + WINDOW)]);
  for (const entry of calendar.airingAnimes) {
    if (restricted.has(entry.malId || entry.seriesMalId)) entry.isAdult = true;
  }
  return calendar;
}

function createCalendar(redis, load = retrieveWithRatings, clock = () => Math.floor(Date.now() / 1000)) {
  let snapshot;
  let pending;
  let retryAfter = 0;

  async function refresh(now) {
    if (redis?.isReady) {
      try {
        const saved = JSON.parse(await redis.get(CACHE_KEY));
        if (saved?.calendar?.airingAnimes?.length && (!snapshot || saved.at > snapshot.at)) snapshot = saved;
        if (snapshot && now - snapshot.at < HOUR) return snapshot.calendar;
      } catch (error) {
        console.warn('Calendar cache read failed', error.message);
      }
    }
    try {
      const calendar = await load(now);
      snapshot = { at: now, calendar };
      if (redis?.isReady) {
        redis
          .set(CACHE_KEY, JSON.stringify(snapshot), { EX: DAY })
          .catch((error) => console.warn('Calendar cache write failed', error.message));
      }
      return calendar;
    } catch (error) {
      retryAfter = now + 120;
      if (!snapshot || now - snapshot.at >= DAY) throw error;
      console.warn('Serving cached calendar', error.message);
      return snapshot.calendar;
    }
  }

  return function getCalendar() {
    const now = clock();
    if (snapshot && now - snapshot.at < HOUR) return Promise.resolve(snapshot.calendar);
    if (now < retryAfter) {
      if (snapshot && now - snapshot.at < DAY) return Promise.resolve(snapshot.calendar);
      return Promise.reject(new Error('Calendar temporarily unavailable'));
    }
    pending ??= refresh(now).finally(() => {
      pending = undefined;
    });
    return pending;
  };
}

module.exports = { createCalendar, retrieve, retrieveWithRatings };
