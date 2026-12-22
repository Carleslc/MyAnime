import calendar from '../../backend/calendar.js';

const getCalendar = calendar.createCalendar();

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
