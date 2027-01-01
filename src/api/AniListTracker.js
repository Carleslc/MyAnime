import { DateTime } from 'luxon';
import { Tracker, trackedAnime } from './Tracker';

const statuses = {
  watching: 'CURRENT',
  on_hold: 'PAUSED',
  plan_to_watch: 'PLANNING',
  completed: 'COMPLETED',
  dropped: 'DROPPED',
};
const statusKeys = Object.fromEntries(Object.entries(statuses).map(([key, value]) => [value, key]));
statusKeys.REPEATING = 'watching';

const entryFields = 'id status progress updatedAt startedAt { year month day } completedAt { year month day }';
const mediaFields = `
  id idMal title { romaji english native } synonyms coverImage { large }
  episodes format genres isAdult status startDate { year month day }
`;

function date(value) {
  if (!value?.year) return;
  const { year, month, day } = value;
  return [year, month, month && day]
    .filter(Boolean)
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

function fuzzyDate(value) {
  if (!value) return;
  const [year, month, day] = value.split('-').map(Number);
  return { year, month, day };
}

function listStatus(entry) {
  if (!entry) return;
  return {
    entryId: entry.id,
    status: statusKeys[entry.status],
    repeating: entry.status === 'REPEATING',
    num_episodes_watched: entry.progress,
    updated_at: DateTime.fromSeconds(entry.updatedAt).toISO(),
    start_date: date(entry.startedAt),
    finish_date: date(entry.completedAt),
  };
}

function parse(entry, compact) {
  const { media } = entry;
  const ids = { id: media.idMal || `anilist-${media.id}`, mediaId: media.id };
  if (compact) return { ...ids, status: statusKeys[entry.status], progress: entry.progress };
  return trackedAnime({
    ...ids,
    entry: listStatus(entry),
    title: media.title.romaji || media.title.english || media.title.native,
    alternativeTitles: { en: media.title.english, ja: media.title.native, synonyms: media.synonyms || [] },
    type: media.format?.toLowerCase(),
    cover: media.coverImage?.large || '/chibi.png',
    totalEpisodes: media.episodes || undefined,
    genres: (media.genres || []).map((name) => name.toLowerCase()),
    rating: media.isAdult ? 'rx' : undefined,
    startDate: date(media.startDate),
    airingStatus: {
      FINISHED: 'finished airing',
      RELEASING: 'currently airing',
      NOT_YET_RELEASED: 'not yet aired',
    }[media.status],
  });
}

export class AniList extends Tracker {
  static image = '/anilist.svg';

  constructor() {
    super({
      name: 'AniList',
      image: AniList.image,
      homeUrl: 'https://anilist.co/',
      profileUrl: 'https://anilist.co/user/',
      registerUrl: 'https://anilist.co/signup',
      baseUrl: 'https://graphql.anilist.co',
    });
  }

  animeUrl(anime) {
    if (!anime.mediaId) return this.homeUrl + 'search/anime?search=' + encodeURIComponent(anime.title);
    return `${this.homeUrl}anime/${anime.mediaId}`;
  }

  async query(query, variables) {
    const { data } = await this.axios.post('', { query, variables });
    if (data.errors?.length || !data.data) throw new Error('AniList request failed');
    return data.data;
  }

  async getProfile(username) {
    const fields = 'id name avatar { large }';
    const user = this.accessToken
      ? (await this.query(`{ Viewer { ${fields} } }`)).Viewer
      : (await this.query(`query ($name: String!) { User(name: $name) { ${fields} } }`, { name: username })).User;
    return { id: user.id, username: user.name, picture: user.avatar?.large };
  }

  async auth(credentials) {
    if (!credentials?.accessToken) return false;
    return this.connect(null, credentials);
  }

  async listPage(filters, page, compact) {
    if (compact) {
      const { MediaListCollection } = await this.query(
        `
        query ($user: Int!, $chunk: Int!) {
          MediaListCollection(userId: $user, type: ANIME, chunk: $chunk, perChunk: 500) {
            hasNextChunk
            lists { entries { status progress media { id idMal } } }
          }
        }`,
        { user: this.profile.id, chunk: page + 1 },
      );
      return {
        items: MediaListCollection.lists.flatMap(({ entries }) =>
          entries.filter(({ media }) => media).map((entry) => parse(entry, true)),
        ),
        more: MediaListCollection.hasNextChunk,
      };
    }
    const status = filters?.map((key) => statuses[key]);
    if (status?.includes('CURRENT')) status.push('REPEATING');
    const { Page } = await this.query(
      `
      query ($user: Int!, $page: Int!, $status: [MediaListStatus]) {
        Page(page: $page, perPage: 50) {
          pageInfo { hasNextPage }
          mediaList(userId: $user, type: ANIME, status_in: $status, sort: UPDATED_TIME_DESC) {
            ${entryFields} media { ${mediaFields} }
          }
        }
      }`,
      { user: this.profile.id, page: page + 1, status },
    );
    return {
      items: Page.mediaList.filter(({ media }) => media).map((entry) => parse(entry, compact)),
      more: Page.pageInfo.hasNextPage,
    };
  }

  async lookup(id) {
    const { Page } = await this.query(
      `
      query ($id: Int!) {
        Page(perPage: 2) {
          media(idMal: $id, type: ANIME) { id episodes mediaListEntry { ${entryFields} } }
        }
      }`,
      { id },
    );
    if (Page.media.length !== 1) return;
    const media = Page.media[0];
    return { mediaId: media.id, num_episodes: media.episodes, my_list_status: listStatus(media.mediaListEntry) };
  }

  async writeEntry(anime, changes) {
    const current = anime.my_list_status;
    const { SaveMediaListEntry } = await this.query(
      `
      mutation ($id: Int, $media: Int!, $status: MediaListStatus!, $progress: Int, $start: FuzzyDateInput, $end: FuzzyDateInput) {
        SaveMediaListEntry(id: $id, mediaId: $media, status: $status, progress: $progress, startedAt: $start, completedAt: $end) {
          ${entryFields}
        }
      }`,
      {
        id: current?.entryId,
        media: anime.mediaId,
        status: current?.repeating && changes.status === 'watching' ? 'REPEATING' : statuses[changes.status],
        progress: changes.num_watched_episodes,
        start: fuzzyDate(changes.start_date),
        end: fuzzyDate(changes.finish_date),
      },
    );
    return listStatus(SaveMediaListEntry);
  }

  async deleteEntry(id) {
    const { DeleteMediaListEntry } = await this.query(
      'mutation ($id: Int!) { DeleteMediaListEntry(id: $id) { deleted } }',
      { id },
    );
    return DeleteMediaListEntry.deleted;
  }
}

const stateKey = 'oauth.AniList';
export const clientId = import.meta.env.ANILIST_CLIENT_ID;

export function authorizeAniList() {
  const state = crypto.randomUUID();
  sessionStorage.setItem(stateKey, state);
  const params = new URLSearchParams({ client_id: clientId, response_type: 'token', state });
  location.assign('https://anilist.co/api/v2/oauth/authorize?' + params);
}

export function takeAniListCallback() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.has('access_token') && !params.has('error')) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  const expected = sessionStorage.getItem(stateKey);
  sessionStorage.removeItem(stateKey);
  const accessToken = params.get('access_token');
  const seconds = Number(params.get('expires_in'));
  if (!expected || expected !== params.get('state') || !accessToken || !Number.isSafeInteger(seconds) || seconds <= 0)
    return null;
  return { accessToken, expiration: DateTime.utc().plus({ seconds }) };
}
