import { DateTime } from 'luxon';
import { Tracker, trackedAnime } from './Tracker';
import { encodeParams } from './API';

const statuses = {
  watching: 'current',
  on_hold: 'on_hold',
  plan_to_watch: 'planned',
  completed: 'completed',
  dropped: 'dropped',
};
const statusKeys = Object.fromEntries(Object.entries(statuses).map(([key, value]) => [value, key]));
const jsonApi = { 'Content-Type': 'application/vnd.api+json', Accept: 'application/vnd.api+json' };
const pageSize = 100;

function listStatus(entry) {
  if (!entry) return;
  const { status, progress, startedAt, finishedAt, updatedAt } = entry.attributes;
  return {
    entryId: entry.id,
    status: statusKeys[status],
    num_episodes_watched: progress,
    start_date: startedAt?.slice(0, 10),
    finish_date: finishedAt?.slice(0, 10),
    updated_at: updatedAt,
  };
}

function parsePage({ data, included = [], links }, compact) {
  const resources = new Map(included.map((item) => [item.type + ':' + item.id, item]));
  const resolve = (ref) => ref && resources.get(ref.type + ':' + ref.id);
  const items = data.map((entry) => {
    const resource = resolve(entry.relationships?.anime?.data);
    if (!resource) return null;
    const { id: mediaId, attributes: anime, relationships = {} } = resource;
    const matches = (relationships.mappings?.data || [])
      .map(resolve)
      .filter((item) => item?.attributes.externalSite === 'myanimelist/anime');
    const malId = matches.length === 1 && Number(matches[0].attributes.externalId);
    const id = Number.isSafeInteger(malId) && malId > 0 ? malId : `kitsu-${mediaId}`;
    if (compact)
      return { id, mediaId, status: statusKeys[entry.attributes.status], progress: entry.attributes.progress };
    const titles = anime.titles || {};
    const genres = (relationships.genres?.data || [])
      .map(resolve)
      .filter(Boolean)
      .map(({ attributes }) => attributes.name.toLowerCase());
    return trackedAnime({
      id,
      mediaId,
      entry: listStatus(entry),
      title: anime.canonicalTitle || titles.en_jp || titles.en,
      alternativeTitles: {
        en: titles.en,
        ja: titles.ja_jp,
        synonyms: [titles.en_jp, ...(anime.abbreviatedTitles || [])].filter(Boolean),
      },
      type: anime.subtype?.toLowerCase(),
      cover: anime.posterImage?.medium || '/chibi.png',
      totalEpisodes: anime.episodeCount || undefined,
      genres,
      rating: anime.nsfw ? 'rx' : anime.ageRating,
      startDate: anime.startDate,
      airingStatus: {
        current: 'currently airing',
        finished: 'finished airing',
        tba: 'not yet aired',
        unreleased: 'not yet aired',
        upcoming: 'not yet aired',
      }[anime.status],
    });
  });
  return { items: items.filter(Boolean), more: Boolean(links?.next) };
}

export class Kitsu extends Tracker {
  static image = '/kitsu.svg';

  constructor() {
    super({
      name: 'Kitsu',
      image: Kitsu.image,
      homeUrl: 'https://kitsu.app/',
      profileUrl: 'https://kitsu.app/users/',
      registerUrl: 'https://kitsu.app/',
      baseUrl: 'https://kitsu.app/api',
      headers: { Accept: jsonApi.Accept },
      tokenLifespanDays: 30,
    });
  }

  animeUrl(anime) {
    if (!anime.mediaId) return this.homeUrl + 'anime?text=' + encodeURIComponent(anime.title);
    return `${this.homeUrl}anime/${anime.mediaId}`;
  }

  async token(params) {
    const { data } = await this.axios.post('/oauth/token', encodeParams(params), {
      headers: { Accept: 'application/json', Authorization: null, 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    if (!data.access_token || !(data.expires_in > 0)) throw new Error('Invalid Kitsu session');
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiration: DateTime.utc().plus({ seconds: data.expires_in }),
    };
  }

  async auth(username, password) {
    return this.connect(null, await this.token({ grant_type: 'password', username, password }));
  }

  async refreshAccessToken() {
    const credentials = await this.token({ grant_type: 'refresh_token', refresh_token: this.refreshToken });
    this.setAuthInfo(credentials);
    this.saveAuthInfo();
  }

  async getProfile(username) {
    const fields = { 'fields[users]': 'slug,name,avatar' };
    let user;
    if (!this.accessToken && /^\d+$/.test(username)) {
      const { data } = await this.axios.get('/edge/users/' + username, { params: fields });
      user = data.data;
    } else {
      const find = async (filters) => {
        const { data } = await this.axios.get('/edge/users', { params: { ...fields, ...filters } });
        return data.data.length === 1 ? data.data[0] : null;
      };
      user = this.accessToken
        ? await find({ 'filter[self]': true })
        : (await find({ 'filter[slug]': username })) || (await find({ 'filter[name]': username }));
    }
    if (!user) return;
    return { id: user.id, username: user.attributes.slug || user.id, picture: user.attributes.avatar?.medium };
  }

  async listPage(filters, page, compact) {
    const { data } = await this.axios.get('/edge/library-entries', {
      params: {
        'filter[userId]': this.profile.id,
        'filter[kind]': 'anime',
        'filter[status]': filters?.map((key) => statuses[key]).join(','),
        sort: '-updatedAt',
        'page[limit]': pageSize,
        'page[offset]': page * pageSize,
        include: compact ? 'anime.mappings' : 'anime.mappings,anime.genres',
        'fields[libraryEntries]': compact
          ? 'status,progress,anime'
          : 'anime,status,progress,startedAt,finishedAt,updatedAt',
        'fields[anime]': compact
          ? 'mappings'
          : 'mappings,genres,canonicalTitle,titles,abbreviatedTitles,subtype,episodeCount,startDate,status,ageRating,posterImage,nsfw',
        'fields[mappings]': 'externalSite,externalId',
      },
    });
    return parsePage(data, compact);
  }

  async lookup(id) {
    const { data } = await this.axios.get('/edge/mappings', {
      params: {
        'filter[externalSite]': 'myanimelist/anime',
        'filter[externalId]': id,
        include: 'item',
        'fields[anime]': 'episodeCount',
      },
    });
    if (data.data.length !== 1 || data.included?.[0]?.type !== 'anime') return;
    const media = data.included[0];
    if (!this.profile || !this.accessToken) return { mediaId: media.id };
    const { data: entries } = await this.axios.get('/edge/library-entries', {
      params: { 'filter[userId]': this.profile.id, 'filter[animeId]': media.id },
    });
    return {
      mediaId: media.id,
      num_episodes: media.attributes.episodeCount,
      my_list_status: listStatus(entries.data[0]),
    };
  }

  async writeEntry(anime, changes) {
    const id = anime.my_list_status?.entryId;
    const attributes = {
      status: statuses[changes.status],
      progress: changes.num_watched_episodes,
      startedAt: changes.start_date,
      finishedAt: changes.finish_date,
    };
    const data = { type: 'libraryEntries', attributes };
    if (id) {
      data.id = id;
    } else {
      data.relationships = {
        user: { data: { type: 'users', id: this.profile.id } },
        anime: { data: { type: 'anime', id: anime.mediaId } },
      };
    }
    const response = id
      ? await this.axios.patch('/edge/library-entries/' + id, { data }, { headers: jsonApi })
      : await this.axios.post('/edge/library-entries', { data }, { headers: jsonApi });
    return listStatus(response.data.data);
  }

  async deleteEntry(id) {
    await this.axios.delete('/edge/library-entries/' + id, { headers: jsonApi });
    return true;
  }
}
