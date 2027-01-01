import { newAxios } from './API';

const query = `
  query ($id: Int) {
    Media(idMal: $id, type: ANIME) {
      id
      externalLinks { site url type isDisabled icon color }
    }
  }`;

class AniList {
  constructor() {
    this.axios = newAxios({ baseUrl: 'https://graphql.anilist.co', timeout: 5000 });
    this.media = new Map();
  }

  // The details page and the Anidap link need the same series.
  getMedia(malId) {
    if (!this.media.has(malId)) this.media.set(malId, this.fetchMedia(malId));
    return this.media.get(malId);
  }

  async fetchMedia(malId) {
    try {
      const { data } = await this.axios.post('/', { query, variables: { id: malId } });
      return data?.data?.Media ?? null;
    } catch (error) {
      this.media.delete(malId);
      console.warn('AniList unavailable', error.message);
      return null;
    }
  }
}

export default new AniList();
