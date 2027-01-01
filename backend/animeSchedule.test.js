const test = require('node:test');
const assert = require('node:assert/strict');
const { createSubtitles, isoWeek } = require('./animeSchedule');

const now = Date.parse('2026-12-28T11:00:00Z') / 1000;
const entry = (malId, episode) => ({ malId, title: 'Series', episode, date: '2026-12-28T12:00:00.000Z' });
const sub = (route, episodeNumber, fields) => ({
  route, episodeNumber, airType: 'sub', airingStatus: 'unaired', episodeDate: '2026-12-28T12:30:00Z', ...fields,
});

function server(timetable, calls = []) {
  return async (address, { headers }) => {
    const url = new URL(address);
    calls.push(url);
    assert.equal(headers.Authorization, 'Bearer token');
    const ids = url.searchParams.getAll('mal-ids');
    const anime = ids.map((id) => ({ route: 'show-' + id, websites: { mal: `myanimelist.net/anime/${id}/Show` } }));
    const week = url.searchParams.get('week') === '53' ? timetable : [];
    return { ok: true, json: async () => (url.pathname.endsWith('/anime') ? { anime } : week) };
  };
}

test('finds ISO weeks across a 53-week year', () => {
  const week = (date) => isoWeek(Date.parse(date) / 1000);
  assert.deepEqual(week('2026-12-27T23:59:00Z'), { year: 2026, week: 52 });
  assert.deepEqual(week('2027-01-03T12:00:00Z'), { year: 2026, week: 53 });
  assert.deepEqual(week('2027-01-04T00:00:00Z'), { year: 2027, week: 1 });
});

test('adds subtitle releases by MAL ID and episode, including double episodes', async () => {
  const entries = [entry(1, 3), entry(1, 4), entry(2, 1), entry(3, 1), entry(4, 1), entry(5, 1), entry(null, 1)];
  await createSubtitles('token', server([
    sub('show-1', 4, { subtractedEpisodeNumber: 3 }),
    sub('show-2', 1, { airType: 'raw' }),
    sub('show-3', 1, { airingStatus: 'delayed-air' }),
    sub('show-4', 1, { episodeDate: '0001-01-01T00:00:00Z' }),
    sub('show-5', 2),
    sub('unknown', 1),
  ]))(now, entries);
  const date = '2026-12-28T12:30:00.000Z';
  assert.deepEqual(entries.map(({ subDate }) => subDate), [date, date, ...Array(5).fill(undefined)]);
});

test('requests IDs in pages once and reuses the links', async () => {
  const calls = [];
  const addSubtitles = createSubtitles('token', server([], calls));
  const entries = Array.from({ length: 20 }, (_, i) => entry(i + 1, 1));
  await addSubtitles(now, entries);
  const weeks = calls.filter(({ pathname }) => pathname.endsWith('/timetables/sub'));
  assert.deepEqual(weeks.map(({ searchParams: p }) => `${p.get('year')}-${p.get('week')}`), [
    '2026-51', '2026-52', '2026-53', '2027-1',
  ]);
  assert.deepEqual(
    calls.filter(({ pathname }) => pathname.endsWith('/anime')).map((url) => url.searchParams.getAll('mal-ids').length),
    [18, 2],
  );
  calls.length = 0;
  await addSubtitles(now, entries);
  assert.ok(calls.every(({ pathname }) => pathname.endsWith('/timetables/sub')));
});

test('keeps the other subtitles when a page of IDs fails and retries it later', async () => {
  const respond = server([sub('show-1', 1), sub('show-20', 1)]);
  let fail = true;
  const addSubtitles = createSubtitles('token', async (url, options) =>
    fail && /mal-ids=20\b/.test(url) ? { ok: false, status: 500 } : respond(url, options),
  );
  const load = async () => {
    const entries = Array.from({ length: 20 }, (_, i) => entry(i + 1, 1));
    await addSubtitles(now, entries);
    return entries.filter(({ subDate }) => subDate).map(({ malId }) => malId);
  };
  assert.deepEqual(await load(), [1]);
  fail = false;
  assert.deepEqual(await load(), [1, 20]);
});

test('leaves the calendar as it is without a token or when the service fails', async () => {
  const entries = [entry(1, 3)];
  await createSubtitles(undefined, () => assert.fail('should not fetch'))(now, entries);
  await createSubtitles('token', async () => ({ ok: false, status: 401 }))(now, entries);
  assert.deepEqual(entries, [entry(1, 3)]);
});
