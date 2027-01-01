const test = require('node:test');
const assert = require('node:assert/strict');
const { adultIds } = require('./malLinks');
const { retrieve, retrieveWithRatings, createCalendar } = require('./calendar');
const { streamingPlatforms } = require('./platforms.mjs');

const now = Date.parse('2026-12-21T11:00:00Z') / 1000;
const row = { airingAt: now, episode: 3, media: { idMal: 42, title: { romaji: 'Series' } } };
const page = (airingSchedules, hasNextPage = false) => ({ pageInfo: { hasNextPage }, airingSchedules });

test('retains the adult flag even without MAL metadata or genres', async () => {
  const media = { ...row.media, idMal: null, isAdult: true };
  const result = await retrieve(now, async () => page([{ ...row, media }]));
  assert.equal(result.airingAnimes[0].isAdult, true);
});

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

test('resolves a missing ID once per series and respects native titles, seasons and year', async () => {
  const media = { id: 700, idMal: null, title: { romaji: 'Show Season 4' }, startDate: { year: 2026 } };
  let searches = 0;
  const result = await retrieve(
    now,
    async () => page([{ ...row, media }, { ...row, media, episode: 4 }, row]),
    async () => {
      searches++;
      return [
        { id: 10, title: 'Show 3rd Season' },
        { id: 11, title: 'Show: 4th Season', start_date: '2021' },
        { id: 12, title: 'Show: 4th Season', start_date: '2026-04-01' },
      ];
    },
  );
  assert.equal(searches, 1);
  assert.deepEqual(result.airingAnimes.map((entry) => entry.malId), [12, 12, 42]);
});

test('keeps ambiguous and unavailable matches unlinked and separates arc numbering', async () => {
  const rows = [1, 2, 155723, 3].map((id) => ({
    ...row, media: { id, idMal: null, title: { romaji: 'Title ' + id, native: '作品' } },
  }));
  const result = await retrieve(now, async () => page(rows), async ({ id }) => {
    if (id === 2) throw new Error('offline');
    if (id === 3) return [{ id: 9, title: 'MAL', alternative_titles: { ja: '作品' } }];
    return [{ id: 4, title: 'Title 1' }, { id: 5, title: 'Title 1' }];
  });
  assert.deepEqual(result.airingAnimes.map((entry) => entry.malId), [null, null, null, 9]);
  assert.equal(result.airingAnimes[2].seriesMalId, 41409);
});

test('uses MAL R18+ genres across the Japanese season boundary without excluding all Ecchi', async () => {
  const seasons = [];
  const request = async (url) => {
    seasons.push(url.pathname);
    assert.equal(url.searchParams.get('nsfw'), 'true');
    const nodes = [
      { id: 1, genres: [{ name: 'Erotica' }] },
      { id: 2, rating: 'r+', genres: [{ name: 'Ecchi' }] },
      { id: 3, rating: 'rx' },
    ];
    return { ok: true, json: async () => ({ data: nodes.map((node) => ({ node })) }) };
  };
  const time = Date.parse('2026-12-23T15:00:00Z') / 1000;
  const schedule = async () => ({
    airingAnimes: [{ malId: 1 }, { malId: 2 }, { seriesMalId: 3 }, { malId: null, isAdult: true }],
  });
  const result = await retrieveWithRatings(time, schedule, (from, to) => adultIds(from, to, request));
  assert.deepEqual(seasons, ['/v2/anime/season/2026/fall', '/v2/anime/season/2027/winter']);
  assert.deepEqual(result.airingAnimes.map((entry) => !!entry.isAdult), [true, false, true, true]);
});

test('lists each enabled streaming platform once, without links', async () => {
  const link = (site, fields) => ({ site, url: 'http://example.com/' + site, type: 'STREAMING', icon: 'icon', ...fields });
  const externalLinks = [
    link('Crunchyroll', { color: '#F88B24' }), link('Crunchyroll', { url: 'https://example.com/dub' }),
    link('Official Site', { type: 'INFO' }), link('Hulu', { isDisabled: true }), link('Netflix', { url: 'javascript:0' }),
    link('Amazon Prime Video'),
  ];
  const { airingAnimes } = await retrieve(now, async () => page([{ ...row, media: { ...row.media, externalLinks } }]));
  assert.deepEqual(airingAnimes[0].platforms, [
    { name: 'Crunchyroll', icon: 'icon', color: '#F88B24' }, { name: 'Prime Video', icon: 'icon', color: undefined },
  ]);
  assert.equal(streamingPlatforms(externalLinks)[0].url, 'https://example.com/Crunchyroll');
  assert.deepEqual(streamingPlatforms(null), []);
});
