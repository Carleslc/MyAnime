const test = require('node:test');
const assert = require('node:assert/strict');
const { retrieve, createCalendar } = require('./calendar');

const now = Date.parse('2026-12-21T11:00:00Z') / 1000;
const row = { airingAt: now, episode: 3, media: { idMal: 42, title: { romaji: 'Series' } } };
const page = (airingSchedules, hasNextPage = false) => ({ pageInfo: { hasNextPage }, airingSchedules });

test('includes available posters in the same response, even without a MAL ID', async () => {
  const cover = 'https://example.com/poster.jpg';
  const media = { ...row.media, idMal: null, coverImage: { large: cover } };
  const result = await retrieve(now, async () => page([{ ...row, media }]));
  assert.equal(result.airingAnimes[0].cover, cover);
});

test('paginates one fixed window and keeps the earliest airing per MAL ID and episode', async () => {
  const calls = [];
  const result = await retrieve(now, async (variables) => {
    calls.push(variables);
    if (variables.page === 1) return page([{ ...row, airingAt: now + 60 }, row, { ...row, media: null }], true);
    return page([
      { ...row, episode: 4, airingAt: now + 600 },
      { ...row, media: { idMal: 22, title: { english: 'Series' } } },
    ]);
  });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], { ...calls[0], page: 2 });
  assert.ok(calls[0].from < now - 7 * 86400 && calls[0].to > now + 7 * 86400);
  assert.deepEqual(result.airingAnimes, [
    { malId: 42, title: 'Series', episode: 3, date: '2026-12-21T11:00:00.000Z' },
    { malId: 22, title: 'Series', episode: 3, date: '2026-12-21T11:00:00.000Z' },
    { malId: 42, title: 'Series', episode: 4, date: '2026-12-21T11:10:00.000Z' },
  ]);
});

test('keeps unlinked shows distinct by title and deduplicates their episodes', async () => {
  const first = { ...row, media: { idMal: null, title: { romaji: 'Series' } } };
  const second = { ...row, media: { idMal: null, title: { english: 'Another' } } };
  const { airingAnimes } = await retrieve(now, async () =>
    page([{ ...first, airingAt: now + 60 }, second, first, row, { ...row, media: { idMal: null } }]),
  );
  assert.deepEqual(airingAnimes, [
    { malId: null, title: 'Series', episode: 3, date: '2026-12-21T11:00:00.000Z' },
    { malId: null, title: 'Another', episode: 3, date: '2026-12-21T11:00:00.000Z' },
    { malId: 42, title: 'Series', episode: 3, date: '2026-12-21T11:00:00.000Z' },
  ]);
});

test('rejects empty or incomplete responses instead of caching them', async () => {
  await assert.rejects(
    retrieve(now, async () =>
      page([
        { ...row, episode: 0 },
        { ...row, airingAt: null },
      ]),
    ),
    /Empty/,
  );
  await assert.rejects(
    retrieve(now, async ({ page: n }) => (n === 1 ? page([row], true) : null)),
    /Invalid/,
  );
});

test('shares concurrent refreshes, backs off after a failure and expires stale data', async () => {
  let time = now;
  let loads = 0;
  const get = createCalendar(
    null,
    async () => {
      loads += 1;
      if (loads > 1) throw new Error('offline');
      return retrieve(now, async () => page([row]));
    },
    () => time,
  );
  const [a, b] = await Promise.all([get(), get()]);
  assert.equal(a, b);
  assert.equal(await get(), a);
  assert.equal(loads, 1);
  time += 3600;
  assert.equal(await get(), a);
  assert.equal(await get(), a);
  assert.equal(loads, 2);
  time += 86400;
  await assert.rejects(get(), /offline/);
  await assert.rejects(get(), /temporarily unavailable/);
  assert.equal(loads, 3);
});

test('a second process can reuse a recent Redis snapshot', async () => {
  const redis = {
    isReady: true,
    async get() {
      return this.value || null;
    },
    async set(key, value) {
      this.value = value;
    },
  };
  const expected = await createCalendar(redis, () => retrieve(now, async () => page([row])))();
  const cached = createCalendar(redis, () => assert.fail('should not fetch'));
  assert.deepEqual(await cached(), expected);
});

test('includes filtering metadata even without a MAL ID', async () => {
  const media = { ...row.media, idMal: null, format: 'TV_SHORT', genres: ['Sci-Fi', 'Action'] };
  const result = await retrieve(now, async () => page([{ ...row, media }]));
  assert.equal(result.airingAnimes[0].type, 'tv_short');
  assert.deepEqual(result.airingAnimes[0].genres, media.genres);
});
