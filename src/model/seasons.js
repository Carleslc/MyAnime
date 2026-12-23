import { DateTime } from 'luxon';
import { trackingStatuses } from './catalogue';

const seasons = [
  { name: 'winter', icon: 'ac_unit' },
  { name: 'spring', icon: 'local_florist' },
  { name: 'summer', icon: 'wb_sunny' },
  { name: 'fall', icon: 'eco' },
];

export function upcomingSeasons(now) {
  const start = DateTime.fromMillis(now, { zone: 'Asia/Tokyo' }).startOf('quarter');
  return seasons.map((_, index) => {
    const { year, quarter } = start.plus({ quarters: index });
    const season = seasons[quarter - 1];
    return { ...season, year, key: `${year}-${season.name}` };
  });
}

// Keep the precision reported by MAL. A month alone is not a premiere on the first.
export function premiereDate(value, language) {
  if (!value) return '';
  const date = DateTime.fromISO(value, { locale: language });
  if (!date.isValid) return '';
  if (value.length === 4) return value;
  if (value.length === 7) return date.toLocaleString({ month: 'long', year: 'numeric' });
  return date.toLocaleString(DateTime.DATE_MED);
}

function releaseOrder({ start_date: date }) {
  // Put releases with no confirmed day at the end of their announced month.
  return date ? date.replaceAll('-', '').padEnd(8, '9') : '99999999';
}

export function seasonalGroups(items, season, onlyMine = false) {
  const groups = { upcoming: [], airing: [], finished: [], continuing: [] };
  for (const anime of items) {
    if (onlyMine && !trackingStatuses.includes(anime.my_list_status?.status)) continue;
    const start = anime.start_season;
    if (anime.status === 'not_yet_aired') groups.upcoming.push(anime);
    else if (start && (start.year !== season.year || start.season !== season.name)) groups.continuing.push(anime);
    else if (anime.status === 'finished_airing') groups.finished.push(anime);
    else groups.airing.push(anime);
  }
  // Retain MAL popularity order for ties and for titles that already premiered.
  groups.upcoming.sort((a, b) => releaseOrder(a).localeCompare(releaseOrder(b)));
  return Object.entries(groups).filter(([, entries]) => entries.length);
}
