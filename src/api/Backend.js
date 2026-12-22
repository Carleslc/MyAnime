import { newAxios } from './API';

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? '' : 'https://anime.carleslc.me');

export function indexCalendar(airingAnimes) {
  const calendar = Object.create(null);
  for (const { malId, title, episode, date } of airingAnimes) {
    // Older servers only sent the title. Never match a different MAL ID by title.
    const key = malId ? `mal:${malId}` : `title:${title}`;
    if (!Number.isInteger(Number(episode)) || episode <= 0 || !Number.isFinite(Date.parse(date))) continue;
    const episodes = (calendar[key] ??= {});
    episodes[episode] = date;
  }
  return calendar;
}

export default class Backend {
  constructor() {
    this.axios = newAxios({ baseUrl: API_URL, timeout: 20000 });
  }

  async getCalendar() {
    const { data } = await this.axios.get('/calendar');
    return indexCalendar(data.airingAnimes);
  }
}
