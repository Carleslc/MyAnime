import { DateTime } from 'luxon';
import { expect, it } from 'vitest';
import { scheduleLinks, scheduleWeek } from '@/model/schedule';

const today = DateTime.fromISO('2026-03-29', { zone: 'Europe/Madrid', locale: 'es' });

it('groups and sorts exactly seven local days across a daylight-saving change', () => {
  const entries = [
    { date: '2026-03-28T22:59:00Z' }, // yesterday
    { date: '2026-03-29T01:30:00Z' },
    { date: '2026-03-28T23:00:00Z' }, // midnight in Madrid
    { date: '2026-03-29T22:00:00Z' }, // midnight after the change
    { date: '2026-04-04T21:59:00Z' },
    { date: '2026-04-04T22:00:00Z' }, // eighth day
  ];
  const days = scheduleWeek(entries, today);
  expect(days).toHaveLength(7);
  expect(days[0].episodes.map(({ time }) => time.toFormat('HH:mm'))).toEqual(['00:00', '03:30']);
  expect(days[1].episodes[0].time.toRelativeCalendar({ base: today })).toBe('mañana');
  expect(days[2].episodes).toEqual([]);
  expect(days[6].key).toBe('2026-04-04');
  expect(days[6].episodes).toHaveLength(1);
});

const anime = {
  id: 21,
  title: 'Main title',
  cover: 'list.jpg',
  alternativeTitles: { en: 'English', ja: '日本語', synonyms: ['Alias'] },
};
const titleById = (id) => ({ 21: 'Selected', 42: 'Other' })[id];
const links = scheduleLinks({ watching: [anime] }, titleById);

it('trusts the MAL ID and title preference even when the anime is not loaded', () => {
  expect(links({ malId: 42, title: 'Alias', cover: 'schedule.jpg' })).toEqual({
    title: 'Other',
    cover: 'schedule.jpg',
    to: { name: 'anime', params: { id: 42 } },
  });
});

it.each(['Selected', 'English', '日本語', 'Main title', 'Alias'])(
  'links an unambiguous title %s to its list entry',
  (title) => {
    expect(links({ malId: null, title })).toEqual({
      title: 'Selected',
      cover: 'list.jpg',
      to: { name: 'anime', params: { id: 21 } },
    });
  },
);

it('offers a title search when a MAL ID is missing and a match is ambiguous or unknown', () => {
  const ambiguous = scheduleLinks({ watching: [anime], 'on-hold': [{ ...anime, id: 35 }] }, titleById);
  for (const q of ['Alias', 'Unknown title']) {
    expect(ambiguous({ title: q }).to).toEqual({ name: 'search', query: { q } });
  }
});

it('matches tracking status by ID and uses exact titles only for unlinked broadcasts', () => {
  const lookup = scheduleLinks({ 'on-hold': [{ ...anime, status: 'on-hold' }] }, titleById);
  expect(lookup({ malId: 21, title: 'Different' }).status).toBe('on_hold');
  expect(lookup({ malId: null, title: 'Alias' }).status).toBe('on_hold');
  expect(lookup({ malId: 42, title: 'Alias' }).status).toBeUndefined();
});

it('opens the parent MAL series for a separately numbered arc and preserves the arc title', () => {
  const lookup = scheduleLinks({ watching: [{ id: 41409, title: 'Wushen Zhuzai', status: 'watching' }] }, () => null);
  const title = 'Wushen Zhuzai: Da Wei Pian';
  expect(lookup({ malId: null, seriesMalId: 41409, title })).toMatchObject({
    title, status: 'watching', to: { name: 'anime', params: { id: 41409 } },
  });
});
