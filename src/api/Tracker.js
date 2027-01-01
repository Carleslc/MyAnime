import { DateTime } from 'luxon';
import { API } from './API';
import { MyAnimeList } from './MyAnimeList';
import { Anime } from '@/model/Anime';
import { episodeChanges, listChanges, trackingStatuses } from '@/model/catalogue';
import { normalizeType } from '@/model/filters';

// Catalogue links use MAL IDs. Only the tracker's media ID and list entry ID
// may be used for writes, even when the numbers happen to coincide.
export class Tracker extends API {
  constructor(options) {
    super(options);
    this.catalogue = new MyAnimeList({ anonymous: true });
    this.axios.defaults.timeout = 20000;
    this.axios.interceptors.response.use(undefined, (error) => {
      if (error.response?.status === 401 && this.accessToken) {
        this.logout();
        throw this.needsAuth();
      }
      throw error;
    });
  }

  getUserProfileUrl(username) {
    return username ? this.profileUrl + encodeURIComponent(username) : this.homeUrl;
  }

  logout() {
    this.profile = this.badges = null;
    super.logout();
  }

  async connect(username, credentials) {
    this.error = null;
    this.profile = this.badges = null;
    if (credentials) this.setAuthInfo(credentials);
    try {
      if (this.accessToken) await this.authenticated();
      const profile = await this.getProfile(username);
      if (!profile?.id || !profile.username) throw new Error('Profile unavailable');
      this.profile = profile;
      if (credentials) this.saveAuthInfo();
      return profile;
    } catch (error) {
      if (credentials) this.logout();
      throw error;
    }
  }

  async getAnimes(username, status, next = false) {
    if (next && !this.hasNext(username, status)) return [];
    if (this.accessToken) await this.authenticated();
    const cursor = this.getCurrentOffset(username, status, next);
    try {
      const page = await this.listPage([status.replaceAll('-', '_')], cursor.offset);
      cursor.hasNext = page.more;
      cursor.offset++;
      return page.items;
    } catch (error) {
      this.error = new Error(error.message);
      throw error;
    }
  }

  async allEntries(statuses, compact = false) {
    if (this.accessToken) await this.authenticated();
    const entries = new Map();
    for (let page = 0; ; page++) {
      const { items, more } = await this.listPage(statuses, page, compact);
      const before = entries.size;
      for (const anime of items) entries.set(anime.mediaId, anime);
      if (!more) return [...entries.values()];
      if (before === entries.size) throw new Error('Incomplete tracking list');
    }
  }

  async calendarLists() {
    const items = await this.allEntries(trackingStatuses);
    return Object.fromEntries(
      trackingStatuses.map((status) => [status, items.filter((anime) => anime.status.replaceAll('-', '_') === status)]),
    );
  }

  async addBadges(items) {
    if (!this.profile || !items.length) return items;
    // Share a lightweight index across search pages and seasons.
    if (!this.badges || Date.now() - this.badges.time >= 3600000) {
      const pending = this.allEntries(null, true).then(
        (entries) =>
          new Map(
            entries.map(({ id, mediaId, status, progress }) => [
              id,
              { mediaId, my_list_status: { status, num_episodes_watched: progress } },
            ]),
          ),
      );
      this.badges = { pending, time: Date.now() };
      pending.catch(() => {
        if (this.badges?.pending === pending) this.badges = null;
      });
    }
    const index = await this.badges.pending;
    return items.map((item) => ({ ...item, ...index.get(item.id) }));
  }

  async searchAnime(query, offset) {
    const result = await this.catalogue.searchAnime(query, offset);
    return { ...result, items: await this.addBadges(result.items) };
  }

  async seasonAnime(season) {
    return this.addBadges(await this.catalogue.seasonAnime(season));
  }

  async animeDetails(id) {
    const anime = await this.catalogue.animeDetails(id);
    anime.my_list_status = undefined;
    if (this.profile && this.accessToken) {
      await this.authenticated();
      const match = await this.lookup(anime.id);
      return match ? { ...anime, ...match } : { ...anime, unlinked: true };
    }

    // Public lists already carry the native media ID. Other catalogue titles
    // need a mapping even when nobody is signed in.
    const [item] = await this.addBadges([anime]);
    if (item.mediaId) return item;
    const match = await this.lookup(anime.id);
    return match ? { ...item, mediaId: match.mediaId } : { ...item, unlinked: true };
  }

  async updateEpisode(anime) {
    return this.save(anime, episodeChanges(anime, DateTime.local().toISODate()));
  }

  async saveListStatus({ anime, status, episodes }) {
    return this.save(anime, listChanges(anime, status, episodes, DateTime.local().toISODate()));
  }

  async save(anime, changes) {
    await this.authenticated();
    if (!anime.mediaId || !this.profile) throw new Error('Missing media or profile');
    const data = await this.writeEntry(anime, changes);
    if (!data?.entryId || !data.status) throw new Error('Missing list entry');
    this.badges = null;
    return { ok: true, data };
  }

  async removeFromList(id, entryId) {
    await this.authenticated();
    if (!id || !entryId || !this.profile) throw new Error('Missing list entry or profile');
    const ok = await this.deleteEntry(entryId);
    if (ok) this.badges = null;
    return { ok };
  }
}

export function trackedAnime({ id, mediaId, entry, type, ...fields }) {
  const anime = new Anime({
    ...fields,
    id,
    type: normalizeType(type),
    status: entry.status.replaceAll('_', '-'),
    lastWatchedEpisode: entry.num_episodes_watched,
    watchStartDate: entry.start_date,
    watchFinishDate: entry.finish_date,
    updatedAt: entry.updated_at,
  });
  anime.mediaId = mediaId;
  anime.my_list_status = entry;
  return anime;
}
