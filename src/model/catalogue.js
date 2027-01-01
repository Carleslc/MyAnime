import { DateTime } from 'luxon';
import { visibleRating } from '@/model/filters';

export const statusIcons = {
  watching: 'visibility',
  on_hold: 'pause',
  plan_to_watch: 'watch_later',
  dropped: 'cancel',
  completed: 'library_add_check',
};

export function listNotification(message, status) {
  if (!status) return { message, color: 'primary' };
  return { message, color: status === 'completed' ? 'positive' : 'primary', icon: statusIcons[status] };
}

export function statusNotification(t, title, status) {
  const label = t('status.' + statusKey(status));
  return listNotification(t('statusChanged', { title, status: label }), status);
}

export const listStatuses = Object.keys(statusIcons);
export const trackingStatuses = ['watching', 'on_hold', 'plan_to_watch'];

// In display order. Crossovers and promotional shorts (character, other) are left out.
export const relationTypes = [
  'prequel',
  'sequel',
  'parent_story',
  'full_story',
  'side_story',
  'spin_off',
  'alternative_version',
  'alternative_setting',
  'summary',
];

export function relatedAnime(anime, showRx) {
  const seen = new Set([anime.id]);
  const date = ({ node }) => node.start_date || '9999';
  return (anime.related_anime || [])
    .filter(({ node, relation_type }) => relationTypes.includes(relation_type) && node?.id && visibleRating(node, showRx))
    .sort(
      (a, b) =>
        relationTypes.indexOf(a.relation_type) - relationTypes.indexOf(b.relation_type) ||
        date(a).localeCompare(date(b)),
    )
    .filter(({ node }) => !seen.has(node.id) && seen.add(node.id));
}

// MAL only lists direct relations. Chiaki orders the whole franchise by MAL ID.
export function watchOrderUrl(anime) {
  return `https://chiaki.site/?/tools/watch_order/id/${anime.id}`;
}

export function formatDate(value, language) {
  const date = DateTime.fromISO(value).setLocale(language);
  return value.length === 10 && date.isValid ? date.toLocaleString(DateTime.DATE_MED) : value;
}

export function statusKey(status) {
  return { on_hold: 'onHold', plan_to_watch: 'planToWatch' }[status] || status;
}

export function formatType(type, translate) {
  if (type === 'unknown') return translate('catalogue.unknownFormat');
  if (type === 'tv_special') return translate('special') + ' TV';
  if (['movie', 'special', 'music'].includes(type)) return translate(type);
  return type?.replaceAll('_', ' ').toUpperCase();
}

export function isSingleRelease(anime) {
  return anime.media_type === 'movie' || anime.num_episodes === 1;
}

export function animeFacts(anime, translate, language) {
  const single = isSingleRelease(anime);
  const duration = anime.average_episode_duration ? Math.round(anime.average_episode_duration / 60) + ' min' : null;
  const dates = [...new Set([anime.start_date, anime.end_date].filter(Boolean))];
  const facts = {
    format: formatType(anime.media_type, translate),
    episodeCount: !single && anime.num_episodes,
    dates: dates.map((date) => formatDate(date, language)).join(' – '),
    [single ? 'duration' : 'episodeDuration']: duration,
    studios: anime.studios?.map((studio) => studio.name).join(', '),
  };
  return Object.fromEntries(Object.entries(facts).filter(([, value]) => value));
}

export function validProgress(status, episodes, total) {
  if (!listStatuses.includes(status) || !Number.isInteger(episodes) || episodes < 0) return false;
  if (!total) return true;
  if (status === 'completed') return episodes === total;
  return episodes < total;
}

export function listChanges(anime, status, episodes, today) {
  if (!validProgress(status, episodes, anime.num_episodes)) throw new Error('Invalid list status or episode count');
  const current = anime.my_list_status;
  const changes = { status };
  if (episodes !== (current?.num_episodes_watched ?? 0)) changes.num_watched_episodes = episodes;
  const starting = status === 'watching' && current?.status !== status;
  const singleEpisode = status === 'completed' && anime.num_episodes === 1 && !current?.num_episodes_watched;
  if ((starting || singleEpisode) && !current?.start_date) changes.start_date = today;
  if (status === 'completed' && current?.status !== status && !current?.finish_date) changes.finish_date = today;
  return changes;
}

export function episodeChanges(anime, today) {
  const update = {
    num_watched_episodes: anime.nextEpisode,
    status: anime.isLastEpisode ? 'completed' : 'watching',
  };
  if (anime.nextEpisode === 1 && !anime.watchStartDate) update.start_date = today;
  if (anime.isLastEpisode && !anime.watchFinishDate) update.finish_date = today;
  return update;
}
