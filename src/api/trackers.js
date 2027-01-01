import { markRaw } from 'vue';
import { MyAnimeList } from './MyAnimeList';
import { AniList } from './AniListTracker';
import { Kitsu } from './Kitsu';

const services = { MyAnimeList, AniList, Kitsu };
export const trackers = Object.keys(services);

export function createTracker(name) {
  const Service = trackers.includes(name) ? services[name] : MyAnimeList;
  return markRaw(new Service());
}
