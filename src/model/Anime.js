import { DateTime } from 'luxon';

export class Anime {
  /**
   * @param {Object} anime - anime object
   * @param {String} anime.id - provider's anime id
   * @param {String} anime.title - main title
   * @param {Object} anime.alternativeTitles - alternative titles
   * @param {String?} anime.alternativeTitles.en - english title
   * @param {String?} anime.alternativeTitles.ja - Japanese title
   * @param {Array} anime.alternativeTitles.synonyms - alternative titles
   * @param {String} anime.cover - image url
   * @param {String} anime.status - watching, on-hold, plan-to-watch
   * @param {String} anime.type - tv, ova, movie, special, ona, music, unknown
   * @param {Array} anime.genres - action, adventure, cars, comedy, dementia, demons, drama, ecchi, fantasy, game, harem, hentai, historical, horror, josei, kids, magic, martial arts, mecha, military, music, mystery, parody, police, psychological, romance, samurai, school, sci-fi, seinen, shoujo, shoujo ai, shounen, shounen ai, slice of life, space, sports, super power, supernatural, thriller, vampire, yaoi, yuri
   * @param {Number?} anime.totalEpisodes - anime total episodes
   * @param {String?} anime.startDate - anime start date (yyyy-MM-dd) (JST)
   * @param {Object?} anime.broadcast - anime episodes broadcasting
   * @param {String} anime.broadcast.weekday - monday to sunday (JST)
   * @param {String?} anime.broadcast.time - HH:mm (JST)
   * @param {String?} anime.airingStatus - not yet aired, currently airing, finished airing
   * @param {String?} anime.watchStartDate - personal start date on MyAnimeList
   * @param {String?} anime.watchFinishDate - personal finish date on MyAnimeList
   * @param {String?} anime.updatedAt - last time this anime was updated in user's list
   * @param {Number} anime.lastWatchedEpisode - user's last watched episode
   */
  constructor({
    id,
    title,
    alternativeTitles,
    cover,
    status,
    type,
    genres,
    totalEpisodes,
    startDate,
    broadcast,
    airingStatus,
    watchStartDate,
    watchFinishDate,
    updatedAt,
    lastWatchedEpisode = 0,
  }) {
    this.id = id;
    this.title = title;
    this.alternativeTitles = alternativeTitles;
    this.cover = cover;
    this.status = status;
    this.type = type;
    this.genres = genres;
    this.totalEpisodes = totalEpisodes;
    this.broadcast = broadcast;
    this.airingStatus = airingStatus;
    this.watchStartDate = watchStartDate;
    this.watchFinishDate = watchFinishDate;
    this.updatedAt = DateTime.fromISO(updatedAt);
    this.lastWatchedEpisode = lastWatchedEpisode;

    this.setAiringDate(startDate);
  }

  get titles() {
    const titles = [this.title];
    if (this.alternativeTitles.en && this.alternativeTitles.en !== this.title) {
      titles.push(this.alternativeTitles.en);
    }
    titles.push(...(this.alternativeTitles.synonyms || []));
    // Keep provider-specific spellings separate from the synonyms supplied by MAL.
    const titleWithoutDashes = this.title.replace('-', '');
    if (!titles.includes(titleWithoutDashes)) titles.push(titleWithoutDashes);
    return titles;
  }

  get hasManyEpisodes() {
    return this.type === 'tv' || this.totalEpisodes > 1;
  }

  get nextEpisode() {
    return this.lastWatchedEpisode + 1;
  }

  get isLastEpisode() {
    return this.totalEpisodes === this.nextEpisode;
  }

  get isCompleted() {
    return this.nextEpisode > this.totalEpisodes;
  }

  get progress() {
    return this.totalEpisodes ? this.nextEpisode / this.totalEpisodes : 0;
  }

  get isAired() {
    return (
      (this.airingStatus && this.airingStatus !== 'not yet aired') ||
      (this.airingDate && this.airingDate <= DateTime.local())
    );
  }

  setAiringDate(startDate) {
    function fromFormat(format) {
      return DateTime.fromFormat(startDate, format, { zone: 'Asia/Tokyo' });
    }

    if (startDate) {
      const parts = startDate.split('-').length;

      if (parts === 3) {
        this.airingDatePrecision = 'day';
        this.airingDate = fromFormat('yyyy-MM-dd').toLocal();
      } else if (parts === 2) {
        this.airingDatePrecision = 'month';
        this.airingDate = fromFormat('yyyy-MM').endOf('month').toLocal();
      } else if (parts === 1) {
        this.airingDatePrecision = 'year';
        this.airingDate = fromFormat('yyyy').endOf('year').toLocal();
      }
    }
  }
}
