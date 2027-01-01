import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { Settings } from 'luxon';
import { Anime } from '@/model/Anime';
import { MyAnimeList } from '@/api/MyAnimeList';
import Backend, { indexCalendar } from '@/api/Backend';
import { findAiring } from '@/model/airing';
import { providersFor, restoreProviders } from '@/model/providers';
import actions from '@/store/store/actions';
import mutations from '@/store/store/mutations';

vi.mock('quasar', () => ({ LocalStorage: { getItem: () => null }, Notify: { create: vi.fn() }, openURL: vi.fn() }));
vi.mock('@/boot/i18n', () => ({ browserLanguage: 'en', i18n: { locale: { value: 'en' }, t: (key) => key } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  Settings.defaultZone = 'system';
  Settings.now = () => Date.now();
});

it.each([
  ['127.0.0.1', 403, 'The origin "http://127.0.0.1:5187" was not whitelisted by the operator of this proxy.', 'malLocalOrigin'],
  ['example.org', 403, 'The origin "https://example.org" was not whitelisted by the operator of this proxy.', 'malBlockedOrigin'],
  ['localhost', 403, { error: 'too_many_failed_login_attempts' }, 'tooManyFailedLoginAttempts'],
  ['localhost', 400, { error: 'invalid_grant' }, 'invalidGrant'],
  ['localhost', 502, 'Bad gateway', 'malUnavailable'],
])('reports login failure as %s %i %j → %s', async (hostname, status, data, message) => {
  const { Notify } = await import('quasar');
  vi.stubGlobal('location', { hostname });
  const api = new MyAnimeList();
  api.axios.post = vi.fn().mockRejectedValue({ response: { status, data }, config: { data: 'fixture' } });
  const state = { api, username: 'previous', loading: 0 };
  const ctx = { state, commit: (key, payload) => mutations[key](state, payload) };
  expect(await actions.login(ctx, { username: 'sample', password: 'fixture' })).toBe(false);
  expect(state.username).toBe('previous');
  expect(state.loading).toBe(0);
  expect(api.error).not.toHaveProperty('config');
  expect(Notify.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message }));
});

it('requests the calendar once after sign-in, even with an empty list', async () => {
  const state = { api: new MyAnimeList(), username: 'sample', loading: 0 };
  const commit = (key, payload) => mutations[key](state, payload);
  const dispatch = vi.fn().mockResolvedValue(undefined);
  await actions.searchUser({ state, commit, dispatch }, 'sample');
  expect(dispatch).not.toHaveBeenCalledWith('fetchCalendar');
  expect(state.userFetched).toBe(false);
  dispatch.mockResolvedValue([]);
  await actions.searchUser({ state, commit, dispatch }, 'sample');
  expect(dispatch.mock.calls.filter(([name]) => name === 'fetchCalendar')).toHaveLength(1);
  expect(state.userFetched).toBe(true);
  expect(state.loading).toBe(0);
});

it('shares the schedule request with lists and can retry a broken response', async () => {
  const backend = new Backend();
  const episode = { malId: 21, episode: 3, title: 'One Piece', date: '2026-12-21T11:00:00Z', cover: 'poster.jpg' };
  backend.axios.get = vi.fn()
    .mockResolvedValueOnce({ data: { airingAnimes: [null, { ...episode, date: 'invalid' }] } })
    .mockResolvedValueOnce({ data: { airingAnimes: [null, episode] } });
  await expect(backend.getCalendar()).rejects.toThrow('Empty calendar');
  const [schedule, lists] = await Promise.all([backend.getCalendar(), backend.getCalendar()]);
  expect(backend.axios.get).toHaveBeenCalledTimes(2);
  expect(schedule.airingAnimes).toEqual([episode]);
  expect(lists.calendar['mal:21'][3]).toBe(episode.date);
});

it('keeps the previous calendar without reporting a login error when the calendar is down', async () => {
  const { Notify } = await import('quasar');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const backend = { getCalendar: vi.fn().mockRejectedValue(new Error('502')) };
  const state = { backend, calendar: { 'mal:21': { 1: '2026-12-21T11:00:00Z' } }, airingAnimes: [{ malId: 21 }] };
  const commit = (key, payload) => mutations[key](state, payload);
  await actions.fetchCalendar({ state, commit });
  warn.mockRestore();
  expect(state.calendarFailed).toBe(true);
  expect(state.calendar['mal:21'][1]).toBe('2026-12-21T11:00:00Z');
  expect(state.airingAnimes).toEqual([{ malId: 21 }]);
  expect(Notify.create).not.toHaveBeenCalled();
});

function series(fields = {}) {
  return new Anime({
    id: 21,
    title: 'One Piece',
    alternativeTitles: { synonyms: [] },
    type: 'tv',
    status: 'plan-to-watch',
    totalEpisodes: 12,
    ...fields,
  });
}

it.each([
  ['first episode', {}, { start_date: '2026-12-20' }],
  ['watching', { status: 'watching' }, { start_date: '2026-12-20' }],
  ['resuming', { status: 'on-hold', lastWatchedEpisode: 4 }, {}],
  ['preserving a start', { watchStartDate: '2025-01-01' }, {}],
  ['last episode', { lastWatchedEpisode: 11 }, { finish_date: '2026-12-20' }],
  ['movie', { totalEpisodes: 1 }, { start_date: '2026-12-20', finish_date: '2026-12-20' }],
  ['preserving both dates', { totalEpisodes: 1, watchStartDate: '2025-01-01', watchFinishDate: '2025-01-02' }, {}],
])('sends local MAL dates when %s', async (_, fields, dates) => {
  Settings.defaultZone = 'America/Los_Angeles';
  Settings.now = () => Date.parse('2026-12-21T02:00:00Z');
  const anime = series(fields);
  const api = new MyAnimeList();
  api.authenticated = vi.fn();
  api.axios.put = vi.fn().mockResolvedValue({ data: {} });
  await api.updateEpisode(anime);
  const [path, body] = api.axios.put.mock.calls[0];
  expect(path).toBe('/v2/anime/21/my_list_status');
  expect(Object.fromEntries(new URLSearchParams(body))).toEqual({
    num_watched_episodes: String(anime.nextEpisode),
    status: anime.isLastEpisode ? 'completed' : 'watching',
    ...dates,
  });
});

it('reads personal dates independently from the premiere', async () => {
  const api = new MyAnimeList();
  api.authenticated = vi.fn();
  api.get = vi.fn().mockResolvedValue({
    ok: true,
    data: {
      paging: {},
      data: [
        {
          node: {
            id: 21,
            title: 'One Piece',
            rating: 'pg_13',
            media_type: 'tv',
            main_picture: {},
            genres: [],
            alternative_titles: { synonyms: [] },
            start_date: '1999-10-20',
            my_list_status: { status: 'watching', start_date: '2026-01-01', finish_date: '2026-01-02' },
          },
        },
      ],
    },
  });
  const [anime] = await api.getAnimes('sample');
  expect(decodeURIComponent(api.get.mock.calls[0][0])).toContain('alternative_titles{en,ja,synonyms}');
  expect(decodeURIComponent(api.get.mock.calls[0][0])).toMatch(/my_list_status\{[^}]*start_date,finish_date/);
  expect(anime.rating).toBe('pg_13');
  expect(anime.watchStartDate).toBe('2026-01-01');
  expect(anime.watchFinishDate).toBe('2026-01-02');
  expect(anime.airingDate.year).toBe(1999);
});

it('only moves a title after a successful update and removes completed titles', async () => {
  const anime = series({ totalEpisodes: 2 });
  const api = { isFetched: () => true, updateEpisode: vi.fn().mockResolvedValue({ ok: false }) };
  const state = { api, loading: 0, animes: { 'plan-to-watch': [anime], watching: [] } };
  const ctx = { state, commit: (key, payload) => mutations[key](state, payload) };
  await actions.updateEpisode(ctx, anime);
  expect(anime.nextEpisode).toBe(1);
  state.animes.watching.push(series({ status: 'watching' }));
  api.updateEpisode.mockResolvedValue({
    ok: true,
    data: { status: 'watching', num_episodes_watched: 1, start_date: '2026-12-19' },
  });
  await actions.updateEpisode(ctx, anime);
  expect(state.animes.watching).toEqual([anime]);
  expect(state.animes['plan-to-watch']).toHaveLength(0);
  api.updateEpisode.mockResolvedValue({
    ok: true,
    data: { status: 'completed', num_episodes_watched: 2, finish_date: '2026-12-20' },
  });
  await actions.updateEpisode(ctx, anime);
  expect(state.animes.watching).toHaveLength(0);
  expect(anime.watchStartDate).toBe('2026-12-19');
  expect(anime.watchFinishDate).toBe('2026-12-20');
});

it('matches by MAL ID, accepts old calendars and applies the offset once', () => {
  const date = '2026-12-21T13:00:00Z';
  const calendar = indexCalendar([
    { malId: 21, title: 'Different', date, episode: 1 },
    { malId: 23, title: 'One Piece', date, episode: 2 },
  ]);
  expect(findAiring(series(), calendar, { offset: 2 }).date.toUTC().hour).toBe(15);
  expect(findAiring(series({ id: 22 }), calendar, {})).toBeNull();
  expect(findAiring(series(), indexCalendar([{ title: 'One Piece', episode: '1', date }]), {}).date.toUTC().hour).toBe(
    13,
  );
});

it.each([
  ['jkanime', 3],
  ['TioAnime', 2],
  ['AnimeAV1', 2],
])('rounds %s delays up without rounding the broadcast minutes', (label, hours) => {
  const date = '2026-12-21T23:45:00Z';
  const calendar = indexCalendar([{ malId: 21, title: 'One Piece', date, episode: 1 }]);
  const provider = providersFor('es').find((option) => option.label === label);
  const release = findAiring(series(), calendar, provider.value);
  expect(release.date.toUTC().toFormat('yyyy-MM-dd HH:mm')).toBe(`2026-12-22 0${hours - 1}:45`);
  expect(findAiring(series(), calendar, {}).date.toUTC().toMillis()).toBe(Date.parse(date));
});

it('uses the subtitle release on official platforms only, and the estimate without one', () => {
  const entry = { malId: 21, title: 'One Piece', episode: 1, date: '2026-12-21T13:00:00Z' };
  const release = (label, subDate) => {
    const { value } = providersFor('en').find((option) => option.label === label);
    const { date, subtitled } = findAiring(series(), indexCalendar([{ ...entry, subDate }]), value);
    return [date.toUTC().toFormat('HH:mm'), !!subtitled];
  };
  const subDate = '2026-12-21T13:30:00Z';
  for (const label of ['Crunchyroll', 'Netflix', 'Prime Video']) expect(release(label, subDate)).toEqual(['13:30', true]);
  expect(release('AnimeHeaven', subDate)).toEqual(['14:00', false]);
  expect(release('MyAnimeList', subDate)).toEqual(['13:00', false]);
  expect(release('Crunchyroll')).toEqual(['14:00', false]);
  expect(release('Crunchyroll', 'invalid')).toEqual(['14:00', false]);
});

it('uses an exact title for unlinked shows and prioritizes the MAL ID', () => {
  const calendar = indexCalendar([
    { malId: null, title: 'One Piece', episode: 1, date: '2026-12-21T11:00:00Z' },
    { malId: 21, title: 'ONE PIECE', episode: 1, date: '2026-12-21T13:00:00Z' },
  ]);
  expect(findAiring(series(), calendar, {}).date.toUTC().hour).toBe(13);
  expect(findAiring(series({ id: 22 }), calendar, {}).date.toUTC().hour).toBe(11);
  expect(findAiring(series({ id: 22, title: 'One Piece Film' }), calendar, {})).toBeNull();
});

it.each(['English title', '日本語', 'Second synonym'])('matches an unlinked airing by MAL title "%s"', (title) => {
  const anime = series({
    alternativeTitles: { en: 'English title', ja: '日本語', synonyms: ['First synonym', 'Second synonym'] },
  });
  const calendar = indexCalendar([{ malId: null, title, episode: 1, date: '2026-12-21T11:00:00Z' }]);
  expect(findAiring(anime, calendar, { offset: 2 }).date.toUTC().hour).toBe(13);
});

it('prefers the main title and ignores aliases linked to another MAL ID or generated for providers', () => {
  const anime = series({ title: 'Main-Title', alternativeTitles: { en: 'English', synonyms: ['Alias'] } });
  const calendar = indexCalendar([
    { malId: 99, title: 'English', episode: 1, date: '2026-12-21T09:00:00Z' },
    { malId: null, title: 'MainTitle', episode: 1, date: '2026-12-21T10:00:00Z' },
  ]);
  expect(anime.titles).toContain('MainTitle');
  expect(findAiring(anime, calendar, {})).toBeNull();
  expect(findAiring(anime, calendar, {}, 'MainTitle').date.toUTC().hour).toBe(10);
  calendar['title:Alias'] = { 1: '2026-12-21T11:00:00Z' };
  calendar['title:Main-Title'] = { 1: '2026-12-21T12:00:00Z' };
  expect(findAiring(anime, calendar, {}).date.toUTC().hour).toBe(12);
});

it('prefers the selected title among unlinked shows but never overrides a matching MAL ID', () => {
  const anime = series({ alternativeTitles: { synonyms: ['Selected', 'Unavailable'] } });
  const calendar = indexCalendar([
    { malId: null, title: 'One Piece', episode: 1, date: '2026-12-21T11:00:00Z' },
    { malId: null, title: 'Selected', episode: 1, date: '2026-12-21T12:00:00Z' },
  ]);
  expect(findAiring(anime, calendar, {}, 'Selected').date.toUTC().hour).toBe(12);
  expect(findAiring(anime, calendar, {}, 'Unavailable').date.toUTC().hour).toBe(11);
  calendar['mal:21'] = { 1: '2026-12-21T13:00:00Z' };
  expect(findAiring(anime, calendar, {}, 'Selected').date.toUTC().hour).toBe(13);
});

it('uses the Japanese premiere time across the daylight saving transition in Spain', () => {
  Settings.defaultZone = 'Europe/Madrid';
  const broadcast = { weekday: 'monday', time: '00:30' };
  const premiere = (startDate) => series({ startDate, broadcast, airingStatus: 'not yet aired' });
  expect(findAiring(premiere('2026-03-23'), {}, {}).date.toISO()).toBe('2026-03-22T16:30:00.000+01:00');
  expect(findAiring(premiere('2026-03-30'), {}, {}).date.toISO()).toBe('2026-03-29T17:30:00.000+02:00');
});

it('does not count uninterrupted weeks since 1999 to decide if One Piece is available', () => {
  const anime = series({
    startDate: '1999-10-20',
    airingStatus: 'currently airing',
    broadcast: { weekday: 'sunday', time: '23:15' },
    totalEpisodes: undefined,
    lastWatchedEpisode: 1180,
  });
  expect(findAiring(anime, {}, {})).toBeNull();
  const calendar = { 'mal:21': { 1180: '2026-09-27T14:16:00Z' } };
  expect(findAiring(anime, calendar, {})).toBeNull();
  anime.lastWatchedEpisode = 1178;
  expect(findAiring(anime, calendar, {})).toEqual({ aired: true });
});

it('orders providers per language without changing selections or the catalogue', () => {
  const state = { language: 'es', providerOrder: {} };
  const initial = providersFor('es');
  const youtube = initial.findIndex((p) => p.label === 'YouTube');
  mutations.moveProvider(state, { from: youtube, to: 0 });
  const saved = JSON.parse(JSON.stringify(state.providerOrder));
  expect(providersFor('es', saved.es)[0]).toBe(initial[youtube]);
  expect(providersFor('en', saved.en)[0].label).toBe('MyAnimeList');
  expect(providersFor('es')).toEqual(initial);
  mutations.moveProvider(state, { from: 0, to: youtube });
  expect(providersFor('es', state.providerOrder.es)).toEqual(initial);
});

it('ignores stale or repeated providers and appends new options', () => {
  const order = ['Netflix', 'Zoro', 'Netflix', 'Animeflix.app'];
  const options = providersFor('es', order);
  expect(options[0].label).toBe('Netflix');
  expect(options.slice(1)).toEqual(providersFor('es').filter((p) => p.label !== 'Netflix'));
  expect(providersFor('es', null)).toEqual(providersFor('es'));
});

it('resolves saved providers by language and drops retired overrides', () => {
  const saved = restoreProviders({ en: 'Google', es: 'AnimeFLV' }, true, 'es');
  expect(saved.en.value.language).toBe('en');
  expect(saved.es.label).toBe('MyAnimeList');
  expect(restoreProviders({ 'One Piece': 'Zoro' }, false, 'en')).toEqual({});
});

it('keeps new catalogues separate from retired providers with similar names', () => {
  const saved = restoreProviders({ en: 'Animeflix', es: 'AnimeID' }, true, 'en');
  expect(saved.en.label).toBe('MyAnimeList');
  expect(saved.es.label).toBe('MyAnimeList');
  expect(restoreProviders({ Naruto: 'Animeflix' }, false, 'en')).toEqual({});
  const entry = restoreProviders({ Naruto: 'Animeflix.app' }, false, 'en').Naruto;
  expect(entry.value.episodeUrl({ title: 'Naruto & friends' })).toBe(
    'https://animeflix.app/search/?q=Naruto%20%26%20friends',
  );
  expect(providersFor('es').some((p) => p.label === entry.label)).toBe(false);
});

it('builds HTTPS links and ships every provider icon locally', () => {
  const args = { anime: series(), title: 'One Piece', episode: 1 };
  for (const language of ['en', 'es']) {
    const options = providersFor(language);
    expect(new Set(options.map((p) => p.label)).size).toBe(options.length);
    for (const { value } of options) {
      expect(value.episodeUrl(args)).toMatch(/^https:\/\//);
      expect(readFileSync('public' + value.icon).length).toBeGreaterThan(100);
    }
  }
  const link = (language, label, params = args) =>
    providersFor(language)
      .find((p) => p.label === label)
      .value.episodeUrl(params);
  expect(link('es', 'TioAnime')).toBe('https://tioanime.com/ver/one-piece-tv-1');
  expect(link('en', 'AnimeHeaven')).toBe('https://animeheaven.me/search.php?s=One%20Piece');
  expect(link('es', 'MonosChinos')).toBe('https://monoschinos.st/ver/one-piece-1');
  expect(link('en', 'Aniyan')).toBe('https://aniyan.to/search?keyword=One%20Piece');
  expect(link('en', 'Gotaku')).toBe('https://gotaku.to/browse?q=One%20Piece');
  expect(link('en', 'Miruro')).toBe('https://miruro.moe/search?query=One%20Piece');
  expect(link('en', 'Animegg')).toBe('https://www.animegg.org/one-piece-episode-1');
  expect(new URL(link('en', 'Netflix', { ...args, title: 'A & B #2' })).searchParams.get('q')).toBe('A & B #2');
});

it('uses a same-provider link or a search when a MALSync entry is obsolete', async () => {
  const { openURL } = await import('quasar');
  const { default: sync } = await import('@/api/MALSync');
  const lookup = vi.spyOn(sync, 'getAnimeSite');
  const open = async (label, site) => {
    lookup.mockResolvedValueOnce(site);
    const option = providersFor('en').find((p) => p.label === label);
    await option.value.open({ anime: series(), title: 'One Piece', episode: 1 });
  };
  await open('Crunchyroll', { url: 'http://www.crunchyroll.com/one-piece' });
  expect(openURL).toHaveBeenLastCalledWith('https://www.crunchyroll.com/search?q=One%20Piece');
  await open('Netflix', { url: 'https://www.netflix.com/title/80107103' });
  expect(openURL).toHaveBeenLastCalledWith('https://www.netflix.com/title/80107103');
  await open('animepahe', { id: '4' });
  expect(openURL).toHaveBeenLastCalledWith('https://animepahe.pw/a/4');
  lookup.mockRestore();
});

it('opens the Anidap episode by AniList ID or searches when there is no match', async () => {
  const { openURL } = await import('quasar');
  const { default: aniList } = await import('@/api/AniList');
  const post = vi.spyOn(aniList.axios, 'post');
  const { open } = providersFor('en').find((p) => p.label === 'Anidap').value;
  const args = { anime: series({ id: 25777 }), title: 'Fate/Zero', episode: 3 };
  post.mockResolvedValueOnce({ data: { data: { Media: { id: 20958 } } } });
  await open(args);
  expect(post.mock.lastCall[1].variables).toEqual({ id: 25777 });
  expect(openURL).toHaveBeenLastCalledWith('https://anidap.lol/watch?id=20958&ep=3');
  await open(args);
  expect(post).toHaveBeenCalledOnce();
  post.mockRejectedValueOnce(new Error('404'));
  await open({ ...args, anime: series({ id: 25778 }) });
  expect(openURL).toHaveBeenLastCalledWith('https://anidap.lol/search?q=Fate%2FZero');
  post.mockRestore();
});

it('does not use a separately numbered arc as evidence for its parent series', () => {
  const entry = { malId: null, seriesMalId: 41409, title: 'Arc', episode: 437, date: '2026-12-27T02:00:00Z' };
  expect(Object.keys(indexCalendar([entry]))).toEqual([]);
});

it('lists a title once when MAL repeats it as a synonym', () => {
  const title = 'Tasogare Otome x Amnesia';
  const en = 'Dusk Maiden of Amnesia';
  const anime = series({ title, alternativeTitles: { en, synonyms: [title, en] } });
  expect(anime.titles).toEqual([title, en]);
  expect(anime.alternativeTitles.synonyms).toEqual([title, en]);
});
