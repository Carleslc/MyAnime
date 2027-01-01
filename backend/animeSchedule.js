const API = 'https://animeschedule.net/api/v3';
const DAY = 24 * 3600;
const PAGE_SIZE = 18;
// The Netlify function waits four seconds for the whole calendar.
const TIMEOUT = 2000;

// AnimeSchedule groups its timetables by ISO week.
function isoWeek(time) {
  const date = new Date(time * 1000);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  const year = date.getUTCFullYear();
  return { year, week: Math.ceil(((date - Date.UTC(year, 0, 1)) / (DAY * 1000) + 1) / 7) };
}

// Adds the English subtitle release (subDate) to the calendar entries that have one.
function createSubtitles(token, request = fetch) {
  // Timetables only identify series by route. Keep the links between refreshes.
  const routes = new Map();

  async function get(path, params) {
    const response = await request(`${API}${path}?${new URLSearchParams(params)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!response.ok) throw new Error(`AnimeSchedule HTTP ${response.status}`);
    return response.json();
  }

  async function linkRoutes(ids) {
    const pages = [];
    for (let i = 0; i < ids.length; i += PAGE_SIZE) pages.push(ids.slice(i, i + PAGE_SIZE));
    // Series in a failed page are requested again on the next refresh.
    await Promise.allSettled(
      pages.map(async (page) => {
        const { anime } = await get('/anime', [['mt', 'any'], ...page.map((id) => ['mal-ids', id])]);
        for (const { route, websites } of anime || []) {
          const id = Number(websites?.mal?.match(/\/anime\/(\d+)/)?.[1]);
          if (route && id) routes.set(route, id);
        }
      }),
    );
  }

  return async function addSubtitles(now, entries) {
    if (!token) return;
    try {
      const linked = new Set(routes.values());
      const ids = [...new Set(entries.map(({ malId }) => malId))].filter((id) => id && !linked.has(id));
      // The calendar covers eight days each way. Subtitles can arrive a few days after the broadcast.
      const weeks = [-8, -1, 6, 13].map((days) => get('/timetables/sub', { ...isoWeek(now + days * DAY), tz: 'UTC' }));
      const [timetables] = await Promise.all([Promise.all(weeks), linkRoutes(ids)]);

      const releases = new Map();
      for (const { route, airType, airingStatus, episodeDate, episodeNumber, subtractedEpisodeNumber } of timetables.flat()) {
        // Series without subtitles appear with their raw broadcast.
        if (airType !== 'sub' || airingStatus === 'delayed-air' || !routes.has(route)) continue;
        const date = new Date(episodeDate);
        // Empty dates are sent as year 1.
        if (!(date.getUTCFullYear() > 1)) continue;
        for (let episode = subtractedEpisodeNumber || episodeNumber; episode <= episodeNumber; episode += 1) {
          releases.set(`${routes.get(route)}:${episode}`, date.toISOString());
        }
      }
      for (const entry of entries) {
        const subDate = releases.get(`${entry.malId}:${entry.episode}`);
        if (subDate) entry.subDate = subDate;
      }
    } catch (error) {
      console.warn('Calendar without subtitle times', error.message);
    }
  };
}

module.exports = { createSubtitles, isoWeek };
