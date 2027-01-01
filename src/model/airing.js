import { DateTime } from 'luxon';

function calendarEpisodes(anime, calendar, selectedTitle) {
  const linked = calendar[`mal:${anime.id}`];
  if (linked) return linked;

  const { en, ja, synonyms } = anime.alternativeTitles || {};
  const titles = new Set([selectedTitle, anime.title, en, ja, ...(synonyms || [])]);
  for (const title of titles) {
    if (title && calendar[`title:${title}`]) return calendar[`title:${title}`];
  }
  return null;
}

function broadcastSlot(weekday, time) {
  return DateTime.fromFormat(`${weekday} ${time || '23:59'}`, 'EEEE HH:mm', { zone: 'Asia/Tokyo', locale: 'en' });
}

// Official platforms use the subtitle release when the calendar has one, instead of the estimated offset.
export function findAiring(anime, calendar, { offset = 0, official } = {}, selectedTitle) {
  if (anime.airingStatus === 'finished airing') return null;
  const episodes = calendarEpisodes(anime, calendar, selectedTitle);
  if (episodes) {
    const subtitles = official && calendar[`sub:${anime.id}`]?.[anime.nextEpisode];
    if (subtitles) return { date: DateTime.fromISO(subtitles), precision: 'time', subtitled: true };
    const date = episodes[anime.nextEpisode];
    if (date) {
      return { date: DateTime.fromISO(date).plus({ hours: offset }), precision: 'time' };
    }
    const numbers = Object.keys(episodes)
      .map(Number)
      .filter((n) => !anime.totalEpisodes || n <= anime.totalEpisodes);
    if (numbers.length && anime.nextEpisode < Math.min(...numbers)) {
      return { aired: true };
    }
  }

  // The recurring MAL slot says nothing about skipped weeks or season breaks.
  if (anime.nextEpisode !== 1 || anime.airingStatus !== 'not yet aired' || !anime.airingDate) return null;
  const { broadcast, airingDatePrecision: precision } = anime;
  if (precision === 'day' && broadcast?.weekday && broadcast.time) {
    const premiere = anime.airingDate.setZone('Asia/Tokyo');
    const slot = broadcastSlot(broadcast.weekday, broadcast.time);
    if (slot.isValid && slot.weekday === premiere.weekday) {
      const date = premiere.set({ hour: slot.hour, minute: slot.minute }).plus({ hours: offset }).toLocal();
      return { date, precision: 'time' };
    }
  }
  return { date: anime.airingDate, precision };
}

// Details show the next broadcast, independently of the viewer's episode count.
export function nextBroadcast(anime, calendar, selectedTitle, now) {
  const premiere = anime.status === 'not_yet_aired';
  if (!premiere && anime.status !== 'currently_airing') return null;

  const episodes = calendarEpisodes(
    { id: anime.id, title: anime.title, alternativeTitles: anime.alternative_titles },
    calendar,
    selectedTitle,
  );
  const next = Object.entries(episodes || {})
    .map(([number, date]) => ({ number: Number(number), date: DateTime.fromISO(date) }))
    .filter(
      ({ number, date }) =>
        date.toMillis() > now && (!premiere || number === 1) && (!anime.num_episodes || number <= anime.num_episodes),
    )
    .sort((a, b) => a.date - b.date)[0];
  if (next) return { ...next, precision: 'time' };

  if (!premiere) return null;
  const japan = DateTime.fromMillis(now, { zone: 'Asia/Tokyo' });
  const start = DateTime.fromISO(anime.start_date, { zone: 'Asia/Tokyo' });
  if (!start.isValid) return null;
  const precision = { 4: 'year', 7: 'month', 10: 'day' }[anime.start_date.length];
  if (!precision || start.endOf(precision) < japan) return null;
  const { day_of_the_week: weekday, start_time: time } = anime.broadcast || {};
  const slot = weekday && broadcastSlot(weekday, time);
  if (precision === 'day' && time && slot?.isValid && slot.weekday === start.weekday) {
    const date = start.set({ hour: slot.hour, minute: slot.minute });
    if (date > japan) return { number: 1, date: date.toLocal(), precision: 'time', estimated: true };
  }
  return { number: 1, date: start, precision };
}
