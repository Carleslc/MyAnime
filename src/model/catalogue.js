import { DateTime } from 'luxon';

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

export function relatedSeasons(anime) {
  const seen = new Set([anime.id]);
  return (anime.related_anime || [])
    .filter(({ node, relation_type }) => {
      if (!['prequel', 'sequel'].includes(relation_type) || !node?.id || seen.has(node.id)) return false;
      seen.add(node.id);
      return true;
    })
    .sort((a, b) => a.relation_type.localeCompare(b.relation_type));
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
