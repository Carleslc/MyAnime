import { client } from '../../backend/mal.json';
import { normalizeType } from '@/model/filters';
import { DateTime } from 'luxon';
import { i18n } from '@/boot/i18n';
import { listChanges, trackingStatuses } from '@/model/catalogue';
import { Anime } from '@/model/Anime';
import { notifyError } from '@/utils/errors';
import { API, encodeParams } from './API';

function parseAnimes(animes) {
  return animes.map((data) => {
    const anime = data.node;

    const fields = {
      id: anime.id,
      title: anime.title,
      alternativeTitles: { synonyms: [], ...anime.alternative_titles },
      cover: anime.main_picture?.medium || '/chibi.png',
      status: anime.my_list_status.status.replace(/_/g, '-'),
      type: normalizeType(anime.media_type),
      rating: anime.rating,
      genres: (anime.genres || []).map((genre) => genre.name.toLowerCase()),
      lastWatchedEpisode: anime.my_list_status.num_episodes_watched,
      startDate: anime.start_date,
      watchStartDate: anime.my_list_status.start_date,
      watchFinishDate: anime.my_list_status.finish_date,
      updatedAt: anime.my_list_status.updated_at,
    };

    if (anime.num_episodes > 0) {
      fields.totalEpisodes = anime.num_episodes;
    }

    if (anime.status) {
      fields.airingStatus = anime.status.replace(/_/g, ' ');
    }

    if (anime.broadcast) {
      fields.broadcast = {
        weekday: anime.broadcast.day_of_the_week,
        time: anime.broadcast.start_time,
      };
    }

    return new Anime(fields);
  });
}

export class MyAnimeList extends API {
  constructor() {
    super({
      name: 'MyAnimeList',
      image: '/mal.png',
      homeUrl: 'https://myanimelist.net/',
      profileUrl: 'https://myanimelist.net/profile/',
      registerUrl: 'https://myanimelist.net/register.php',
      setPasswordUrl: 'https://myanimelist.net/editprofile.php?go=myoptions',
      baseUrl: 'https://api.myanimelist.net',
      version: 'v2',
      headers: {
        'X-MAL-Client-ID': client,
      },
      cors: true,
    });
  }

  animeUrl(anime) {
    return `${this.homeUrl}anime/${anime.id}/`;
  }

  async auth(username, password) {
    const response = await this.postFormEncoded('/auth/token', {
      client_id: client,
      grant_type: 'password',
      username,
      password,
    });
    if (!response.ok) return false;
    if (!response.data?.access_token) {
      notifyError(i18n.t('malUnavailable'));
      return false;
    }
    this.updateAuthInfo(response.data);
    return true;
  }

  onError(e) {
    const { status, data } = e.response || {};
    if (
      status === 403 &&
      typeof data === 'string' &&
      data.includes('was not whitelisted by the operator of this proxy')
    ) {
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);
      notifyError(i18n.t(local ? 'malLocalOrigin' : 'malBlockedOrigin'));
    } else if (!e.response || status >= 500) {
      notifyError(i18n.t('malUnavailable'));
    } else if (data?.error) {
      // e.response.status e.response.data.error (e.response.data.message)
      // 400 invalid_grant (Incorrect username or password.)
      // 403 too_many_failed_login_attempts (Too many failed login attempts. Please try to login again after several hours.)
      const errorCode = e.response.data.error;
      let message = e.response.data.message;
      if (errorCode === 'invalid_grant') {
        message = i18n.t('invalidGrant');
      } else if (errorCode === 'too_many_failed_login_attempts') {
        message = i18n.t('tooManyFailedLoginAttempts');
      }
      notifyError(message);
    } else {
      super.onError(e);
    }
  }

  async refreshAccessToken() {
    if (!this.refreshToken) {
      throw this.needsAuth('Missing refresh token');
    }
    const response = await this.postFormEncoded(
      '/oauth2/token',
      {
        client_id: client,
        grant_type: 'refresh_token',
        refresh_token: this.refreshToken,
      },
      {
        baseURL: 'https://myanimelist.net/v1',
      },
    );
    if (response.ok && response.data) {
      this.updateAuthInfo(response.data);
    } else {
      throw this.needsAuth(this.error);
    }
  }

  updateAuthInfo(data) {
    this.commit('setAuthInfo', {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiration: DateTime.utc().plus({ seconds: data.expires_in }),
    });
  }

  async getUserPicture() {
    await this.authenticated();

    const response = await this.get('/users/@me');

    if (response.ok && response.data) {
      return response.data.picture;
    }
    return null;
  }

  getUserProfileUrl(username) {
    const suffix = username ? `profile/${username}` : '';
    return `https://myanimelist.net/${suffix}`;
  }

  // Catalogue reads are public. Keep their errors independent of list pagination.
  async catalogue(path, params) {
    if (this.accessToken) await this.authenticated();
    const { data } = await this.axios.get(this.url(path), { params, timeout: 15000 });
    return data;
  }

  async searchAnime(q, offset = 0) {
    const data = await this.catalogue('/anime', {
      q,
      offset,
      // MAL's NSFW switch also excludes some non-Rx titles. Filter ratings in the UI.
      nsfw: true,
      limit: 24,
      fields: 'main_picture,media_type,rating,genres,start_date,num_episodes,mean,my_list_status{status}',
    });
    return { items: data.data.map(({ node }) => node), more: Boolean(data.paging?.next && data.data.length) };
  }

  async seasonAnime({ year, name }) {
    const items = new Map();
    let offset = 0;
    while (true) {
      const { data, paging } = await this.catalogue(`/anime/season/${year}/${name}`, {
        nsfw: true,
        sort: 'anime_num_list_users',
        fields: 'main_picture,media_type,rating,genres,start_date,start_season,status,studios,my_list_status{status}',
        limit: 500,
        offset,
      }).catch((error) => {
        // MAL can return not_found for seasons without announcements yet.
        if (!offset && error.response?.status === 404 && error.response.data?.error === 'not_found')
          return { data: [] };
        throw error;
      });
      const previous = items.size;
      for (const { node } of data) items.set(node.id, node);
      if (!paging?.next || previous === items.size) break;
      offset += data.length;
    }
    return [...items.values()];
  }

  async animeDetails(id) {
    const anime = await this.catalogue(`/anime/${id}`, {
      fields: [
        'alternative_titles,main_picture,media_type,genres,status,start_date,end_date,broadcast,num_episodes',
        'synopsis,mean,rank,studios,average_episode_duration',
        'related_anime{media_type,rating,genres,start_date}',
        'my_list_status{num_episodes_watched,status,start_date,finish_date,updated_at}',
      ].join(','),
    });
    if (anime?.id !== Number(id)) throw new Error('Invalid anime response');
    return anime;
  }

  async calendarLists() {
    await this.authenticated();
    // Keep the calendar independent of the grid's lazy-loading offsets.
    const lists = await Promise.all(
      trackingStatuses.map(async (status) => {
        const entries = new Map();
        let offset = 0;
        while (true) {
          const { data, paging } = await this.catalogue('/users/@me/animelist', {
            status,
            offset,
            nsfw: true,
            limit: 1000,
            fields: 'alternative_titles{en,ja,synonyms},main_picture,media_type,rating,genres',
          });
          const count = entries.size;
          for (const { node } of data) {
            entries.set(node.id, {
              id: node.id,
              title: node.title,
              alternativeTitles: node.alternative_titles,
              type: node.media_type,
              rating: node.rating,
              genres: node.genres,
              cover: node.main_picture?.medium,
              status,
            });
          }
          if (!paging?.next) break;
          if (entries.size === count) throw new Error('Incomplete tracking list');
          offset += data.length;
        }
        return [status, [...entries.values()]];
      }),
    );
    return Object.fromEntries(lists);
  }

  async removeFromList(id) {
    await this.authenticated();
    return this.wrapResponse(this.axios.delete(this.url(`/anime/${id}/my_list_status`)));
  }

  async saveListStatus({ anime, status, episodes }) {
    await this.authenticated();
    const changes = listChanges(anime, status, episodes, DateTime.local().toISODate());
    return this.putFormEncoded(`/anime/${anime.id}/my_list_status`, changes);
  }

  async getAnimes(username, status = null, next = false) {
    if (next && !this.hasNext(username, status)) {
      return [];
    }

    await this.authenticated();

    const currentOffset = this.getCurrentOffset(username, status, next);

    const filters = {
      nsfw: true,
      sort: 'list_updated_at',
      offset: currentOffset.offset,
      limit: 50,
      fields: [
        'id',
        'title',
        'alternative_titles{en,ja,synonyms}',
        'main_picture',
        'media_type',
        'rating',
        'genres',
        'status',
        'start_date',
        'end_date',
        'broadcast',
        'num_episodes',
        'my_list_status{num_episodes_watched,status,start_date,finish_date,updated_at}',
      ].join(','),
    };

    if (status) {
      filters.status = status.replace(/-/g, '_');
    }

    const response = await this.get(`/users/${username}/animelist?${encodeParams(filters)}`);

    if (!response.ok) {
      return [];
    }

    if (response.data.paging.next) {
      currentOffset.offset += filters.limit;
    } else {
      currentOffset.hasNext = false;
    }

    return parseAnimes(response.data.data);
  }

  async updateEpisode(anime) {
    await this.authenticated();
    const update = {
      num_watched_episodes: anime.nextEpisode,
      status: anime.isLastEpisode ? 'completed' : 'watching',
    };
    // These are the viewer's calendar dates, independent of the Japanese premiere.
    const today = DateTime.local().toISODate();
    if (anime.nextEpisode === 1 && !anime.watchStartDate) update.start_date = today;
    if (anime.isLastEpisode && !anime.watchFinishDate) update.finish_date = today;

    return this.putFormEncoded(`/anime/${anime.id}/my_list_status`, update);
  }
}
