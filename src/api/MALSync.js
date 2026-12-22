import { newAxios } from './API';

const API_URL = 'https://api.malsync.moe/';

class MALSync {
  constructor() {
    this.axios = newAxios({
      baseUrl: API_URL,
      timeout: 5000,
      cors: true,
    });
  }

  async getAnimeSite(site, animeId, title, type = 'mal') {
    try {
      const { data } = await this.axios.get(`${type}/anime/${animeId}`);
      const entries = Object.entries(data?.Sites?.[site] || {});
      const match = entries.find(([, value]) => value.title === title) || entries[0];
      if (!match) return null;
      const [key, value] = match;
      return { id: value.identifier ?? key, url: value.url, title: value.title };
    } catch (error) {
      console.warn('MALSync unavailable', error.message);
      return null;
    }
  }
}

export default new MALSync();
