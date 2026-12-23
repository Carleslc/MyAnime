import calendar from '../../backend/calendar.js';

async function loadCalendar(now) {
  try {
    const response = await fetch('https://anime.carleslc.me/calendar', {
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { airingAnimes } = await response.json();
    // Reject the legacy title-only format and outdated schedules.
    if (
      !Array.isArray(airingAnimes) ||
      !airingAnimes.some((entry) => entry && 'malId' in entry && Date.parse(entry.date) > now * 1000)
    )
      throw new Error('Missing or outdated schedule');
    return { airingAnimes };
  } catch (error) {
    console.warn('Using AniList fallback', error.message);
    return calendar.retrieveWithRatings(now);
  }
}

const getCalendar = calendar.createCalendar(null, loadCalendar);

export const config = { path: '/calendar' };

export default async function handleCalendar(request) {
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });

  try {
    return Response.json(await getCalendar(), {
      headers: {
        'Cache-Control': 'public, max-age=300',
        'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('Calendar unavailable', error.message);
    return Response.json({ error: 'Calendar temporarily unavailable' }, { status: 503 });
  }
}
