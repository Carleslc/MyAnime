import { newAxios } from './API';

const API_URL = import.meta.env.VITE_API_URL || '';

function validEntry(entry) {
  return (
    typeof entry?.title === 'string' &&
    entry.title.trim() &&
    (entry.malId == null || (Number.isInteger(entry.malId) && entry.malId > 0)) &&
    Number.isInteger(Number(entry.episode)) &&
    entry.episode > 0 &&
    Number.isFinite(Date.parse(entry.date))
  );
}

export function indexCalendar(airingAnimes) {
  const calendar = Object.create(null);
  for (const { malId, seriesMalId, title, episode, date, subDate } of airingAnimes) {
    // A series link may combine several arcs with separate episode numbers on AniList.
    if (!malId && seriesMalId) continue;
    // Older servers only sent the title. Never match a different MAL ID by title.
    const key = malId ? `mal:${malId}` : `title:${title}`;
    const episodes = (calendar[key] ??= {});
    episodes[episode] = date;
    if (malId && Number.isFinite(Date.parse(subDate))) (calendar[`sub:${malId}`] ??= {})[episode] = subDate;
  }
  return calendar;
}

export default class Backend {
  constructor() {
    this.axios = newAxios({ baseUrl: API_URL, timeout: 20000 });
  }

  getCalendar() {
    // The calendar page and the user's lists can load at the same time.
    this.pending ??= this.fetchCalendar().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  async fetchCalendar() {
    const { data } = await this.axios.get('/calendar');
    if (!Array.isArray(data?.airingAnimes)) throw new Error('Invalid calendar');
    const airingAnimes = data.airingAnimes.filter(validEntry);
    if (!airingAnimes.length) throw new Error('Empty calendar');
    return { airingAnimes, calendar: indexCalendar(airingAnimes) };
  }
}
