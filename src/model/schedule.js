import { DateTime } from 'luxon';

// Use calendar days in the viewer's time zone, including 23- and 25-hour days.
export function scheduleWeek(entries, today) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = today.plus({ days: index });
    return { date, key: date.toISODate(), episodes: [] };
  });
  const byDate = new Map(days.map((day) => [day.key, day]));
  for (const entry of entries) {
    const time = DateTime.fromISO(entry.date, { zone: today.zone, locale: today.locale });
    byDate.get(time.toISODate())?.episodes.push({ ...entry, time });
  }
  for (const day of days) day.episodes.sort((a, b) => a.time - b.time);
  return days;
}

export function scheduleLinks(lists, titleById, seasonItems = []) {
  const season = new Map(seasonItems.map((item) => [item.id, item]));
  const byId = new Map();
  const byTitle = new Map();
  for (const anime of Object.values(lists).flat()) {
    byId.set(anime.id, anime);
    const { en, ja, synonyms } = anime.alternativeTitles || {};
    for (const title of [titleById(anime.id), anime.title, en, ja, ...(synonyms || [])]) {
      if (!title) continue;
      // A shared synonym is not enough to identify a specific series.
      if (byTitle.has(title) && byTitle.get(title)?.id !== anime.id) byTitle.set(title, null);
      else byTitle.set(title, anime);
    }
  }

  return (entry) => {
    const linkedId = entry.malId || entry.seriesMalId;
    const anime = linkedId ? byId.get(linkedId) : byTitle.get(entry.title);
    const id = linkedId || anime?.id;
    const title = (id && titleById(id)) || (entry.seriesMalId ? entry.title : anime?.title) || entry.title;
    return {
      title,
      type: anime?.type || season.get(id)?.media_type || entry.type,
      rating: anime?.rating || season.get(id)?.rating || entry.rating,
      genres: anime?.genres || season.get(id)?.genres || entry.genres,
      status: anime?.status?.replaceAll('-', '_'),
      cover: entry.cover || anime?.cover,
      to: Number.isInteger(id) ? { name: 'anime', params: { id } } : { name: 'search', query: { q: title } },
    };
  };
}
