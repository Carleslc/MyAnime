import { newAxios } from './API';

const query = 'query ($id: Int) { Media(idMal: $id, type: ANIME) { id } }';

class AniList {
  constructor() {
    this.axios = newAxios({ baseUrl: 'https://graphql.anilist.co', timeout: 5000 });
  }

  async getId(malId) {
    try {
      const { data } = await this.axios.post('/', { query, variables: { id: malId } });
      return data?.data?.Media?.id ?? null;
    } catch (error) {
      console.warn('AniList ID unavailable', error.message);
      return null;
    }
  }
}

export default new AniList();
