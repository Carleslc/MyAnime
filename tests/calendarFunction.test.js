import { afterEach, expect, it, vi } from 'vitest';

const request = new Request('https://my-anime.netlify.app/calendar');
const episode = { malId: 21, title: 'One Piece', episode: 1234, date: '2030-01-02T00:00:00.000Z' };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function setup(response) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2030-01-01T00:00:00.000Z'));
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(response));
  return (await import('../netlify/functions/calendar.mjs')).default;
}

it('prefers the existing API and caches the result', async () => {
  const data = { airingAnimes: [episode] };
  const handle = await setup(Response.json(data));
  expect(await (await handle(request)).json()).toEqual(data);
  expect(await (await handle(request)).json()).toEqual(data);
  expect(fetch).toHaveBeenCalledExactlyOnceWith('https://anime.carleslc.me/calendar', expect.anything());
});

it.each([
  new Response(null, { status: 502 }),
  Response.json({ airingAnimes: [{ title: 'One Piece', date: episode.date }] }),
  Response.json({ airingAnimes: [{ ...episode, date: '2029-01-01' }] }),
])('falls back to AniList if the server has no current calendar', async (response) => {
  const handle = await setup(response);
  const Page = {
    pageInfo: { hasNextPage: false },
    airingSchedules: [
      {
        media: { idMal: 21, title: { romaji: episode.title } },
        episode: episode.episode,
        airingAt: Date.parse(episode.date) / 1000,
      },
    ],
  };
  fetch.mockResolvedValueOnce(Response.json({ data: { Page } }));
  expect(await (await handle(request)).json()).toEqual({ airingAnimes: [episode] });
  expect(fetch).toHaveBeenNthCalledWith(2, 'https://graphql.anilist.co', expect.anything());
});
