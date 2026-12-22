import { afterEach, expect, it } from 'vitest';
import { Settings } from 'luxon';
import { nextBroadcast } from '@/model/airing';

const now = Date.parse('2026-12-21T11:00:00Z');
const anime = { id: 21, title: 'One Piece', status: 'currently_airing', my_list_status: { num_episodes_watched: 4 } };
const upcoming = { ...anime, status: 'not_yet_aired' };

afterEach(() => {
  Settings.defaultZone = 'system';
});

it('shows the next broadcast instead of the next unwatched episode, in local time', () => {
  Settings.defaultZone = 'Europe/Madrid';
  const calendar = {
    'mal:21': { 5: '2026-12-20T13:00:00Z', 51: '2026-12-26T14:00:00Z', 52: '2026-12-23T12:00:00Z' },
    'title:Choice': { 1: '2026-12-21T12:00:00Z' },
  };
  const result = nextBroadcast(anime, calendar, 'Choice', now);
  expect(result.number).toBe(52);
  expect(result.date.hour).toBe(13);
  expect(result.estimated).toBeFalsy();
  expect(nextBroadcast(anime, calendar, 'Choice', result.date.toMillis()).number).toBe(51);
});

it('uses only episode one for a premiere and checks selected titles and synonyms', () => {
  const title = { ...upcoming, alternative_titles: { synonyms: ['Alias'] } };
  const calendar = {
    'title:Choice': { 1: '2026-12-23T12:00:00Z', 2: '2026-12-22T11:00:00Z' },
    'title:Alias': { 1: '2026-12-25T10:00:00Z' },
  };
  expect(nextBroadcast(title, calendar, 'Choice', now).date.toUTC().day).toBe(23);
  expect(nextBroadcast(title, calendar, '', now).date.toUTC().day).toBe(25);
});

it.each([
  ['2027', 'year'],
  ['2027-01', 'month'],
  ['2027-01-03', 'day'],
])('preserves the announced precision of %s', (start_date, precision) => {
  const slot = nextBroadcast({ ...upcoming, start_date }, {}, '', now);
  expect(slot).toMatchObject({ number: 1, precision });
});

it('labels weekly broadcast estimates and handles Japan crossing midnight', () => {
  Settings.defaultZone = 'Europe/Madrid';
  const broadcast = { day_of_the_week: 'tuesday', start_time: '00:30' };
  const result = nextBroadcast({ ...anime, broadcast }, {}, '', now);
  expect(result.date.toISO()).toBe('2026-12-21T16:30:00.000+01:00');
  expect(result.estimated).toBe(true);
  expect(result.number).toBeUndefined();
  const first = nextBroadcast({ ...upcoming, start_date: '2027-01-05', broadcast }, {}, '', now);
  expect(first.date.toISO()).toBe('2027-01-04T16:30:00.000+01:00');
  expect(first.estimated).toBe(true);
});

it('does not invent a date when the schedule is missing or the series has finished', () => {
  expect(nextBroadcast(upcoming, {}, '', now)).toBeNull();
  expect(nextBroadcast(anime, {}, '', now)).toBeNull();
  expect(nextBroadcast({ ...upcoming, start_date: '2025' }, {}, '', now)).toBeNull();
  expect(nextBroadcast({ ...anime, status: 'finished_airing' }, { 'mal:21': { 1: '2027-01-10' } }, '', now)).toBeNull();
});
