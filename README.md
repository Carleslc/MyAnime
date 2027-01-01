# MyAnime

Watch anime with your favourite provider and track progress on [MyAnimeList](https://myanimelist.net/), [AniList](https://anilist.co/) or [Kitsu](https://kitsu.app/).

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/carleslc)

![MyAnime](https://i.imgur.com/OnxMvdY.png)

[![Netlify Status](https://api.netlify.com/api/v1/badges/4ce00d86-1734-45bf-a867-a89d351e45a8/deploy-status)](https://app.netlify.com/sites/my-anime/deploys)

## How to use

Select **MyAnimeList**, **AniList** or **Kitsu** on the welcome screen. To switch later, use **Settings → Tracking service**. The separate provider menu controls where you watch episodes.

- **MyAnimeList** is the default. Enter your username and sign in as before.
- **AniList** lets you view public lists by username. Choose **Connect to AniList** to authorize updates on AniList. This requires [OAuth configuration](src/README.md#tracking-services) by the site operator.
- **Kitsu** accepts a public profile slug or numeric ID from the profile URL. To update your own lists, sign in with your Kitsu email or username and password.

Select a cover to open the next episode. Use the button at the top right of the cover to mark it as watched. Public profiles are read-only. Signing in loads the authorized account’s lists.

MyAnime remembers each service’s account separately on this browser. Changes go only to the active account. Searching for another user on the same service signs you out of that service. **Sign out** in the tracking menu clears the active session. **Reset settings** clears all sessions and preferences from this browser.

## Search and anime details

Open **Search** and enter at least three characters of a title. Browse the grid without signing in. More results load as you scroll. Open a result to see its synopsis, score, studios and airing dates. The info button on every list card opens the same page. Clicking the cover in a list still opens your provider. The title in an episode’s settings and the link below the play button open the anime on the selected tracking service. If the catalogue has no unique match, the link opens a title search on that service.

Sign in to set **My list** to Watching, On Hold, Plan to Watch, Completed or Dropped. You can start watching without adding the anime to Plan to Watch first. Status changes sync with the selected tracking service immediately. The episode count syncs one second after you stop typing, or immediately if you press Enter or leave the field. Completed and dropped titles remain searchable. To delete an entry and its saved progress, choose **Remove from my list** in the status menu and confirm.

**Official platforms** links to the series on Crunchyroll, Netflix, YouTube and other services listed on [AniList](https://anilist.co/). Availability depends on your region.

Below the synopsis, **Related anime** lists prequels and sequels first, then side stories, spin-offs, alternative versions and summaries from MyAnimeList. R18+ titles follow your preference. MyAnimeList only links directly related titles, so **Watch order** opens the whole franchise in order on [Chiaki](https://chiaki.site/).

## Features

- Cover images and links for the series in which you are interested.
- Easy access to your next episodes in the lists Watching, On Hold and Plan to Watch, with several providers for streaming to choose.
- Filter your tracking lists by episode availability. In **Settings**, choose types (TV, Movie, Special, OVA, ONA, Music, PV, CM) and genres for both your lists and the calendar. A title must match one of the selected types and at least one selected genre. Selecting all genres or clearing the genre filter shows every genre.
- **Show R18+ content** is off by default. It controls tracking lists, both calendar views, search results and the Hentai and Erotica genre options. MyAnime requests the full catalogue and filters locally using the MyAnimeList Rx rating, AniList adult flag, Kitsu age rating or NSFW flag, or either of these genres. This display preference does not block direct links.
- Some series have title synonyms, choose between original or alternative title in the settings of the anime.
- Update your watched episodes on your selected tracking service.

Your preferences are saved in the browser, so you only need to change them when you need it. MyAnime reloads the last profile you used.

MyAnime records the local start date when you mark the first episode as watched and the finish date when you complete the series. Existing personal dates are preserved. A single-episode film can set both dates together.

## Airing schedule

Open **Anime Calendar** from the toolbar or **Settings** without signing in. Choose **Week** to see the next seven days of episodes in local time.

Choose **Seasons** to browse the current season and the next three on MyAnimeList. Upcoming premieres appear first in date order. When only a month or year is known, the calendar shows that instead of guessing a release day. Active type and genre filters appear next to the day or season heading. Change them there or use × to clear a filter in both the calendar and your lists. In either view, turn on **My lists only** to show just Watching, On Hold and Plan to Watch. Open a card for details or to add a title to Plan to Watch. Going back restores the selected day or season and scroll position.

The MyAnime server gets airing times and covers from [AniList](https://anilist.co/). MyAnime matches series by MyAnimeList ID and displays your preferred title. If AniList has no MyAnimeList ID, the server checks the catalogue for a unique matching title or alias and compares release years when known. The app also checks your chosen titles and synonyms in your loaded lists. If it cannot identify a single match, the card opens a title search. If the schedule cannot refresh, you can retry or open [AniChart](https://anichart.net/airing). The last available schedule stays visible while you browse.

Anime details show the next scheduled broadcast or the first episode of an upcoming series, independently of your progress. When a series skips a week, MyAnime waits for a new schedule. An estimated time from MyAnimeList is only used for a dated premiere. Tracking cards can add an estimated publication delay to a known broadcast time. The calendar and details always show the original broadcast in your local time.

### Estimated provider delays

These are approximate defaults for subtitled episodes. Availability varies by series and region. The December 2026 estimates compare matching titles and episode numbers with AniList, with half-hour estimates rounded up to whole hours. Small samples and relative timestamps limit their precision.

| Provider | Added time | Basis |
| --- | --- | --- |
| Crunchyroll | 1 h | [Published simulcast estimate](https://www.crunchyroll.com/premium/offer-anime27) |
| jkanime | 3 h | 6 recent episodes on the [weekly schedule](https://jkanime.net/horario) |
| TioAnime | 2 h | 6 recent episode listings with relative publication times |
| AnimeAV1 | 2 h | 26 episode timestamps on the [schedule](https://animeav1.com/horario) |
| AnimeHeaven | 1 h | 13 [scheduled releases](https://animeheaven.me/) and 2 recent episodes |
| MonosChinos, animepahe | 2 h | Previous estimates, still unverified |

Other providers use the broadcast time as a reference. This does not guarantee that an episode is available.

When the calendar server has an [AnimeSchedule.net](https://animeschedule.net/) token, Crunchyroll, Netflix and Prime Video show the scheduled release of the English subtitles instead. Other providers keep their estimates.

## Providers and search tools

The first provider follows your tracking service. MyAnimeList opens the episode page. AniList and Kitsu open the series page. Choose English or Spanish in **Settings** to change the provider menu. You can also choose a different provider or title for each anime.

| Available in | Providers |
| --- | --- |
| Both languages | Selected tracking service (MyAnimeList, AniList or Kitsu), [Crunchyroll](https://www.crunchyroll.com/), [Netflix](https://www.netflix.com/), [Prime Video](https://www.primevideo.com/) |
| Spanish only | [jkanime](https://jkanime.net/), [TioAnime](https://tioanime.com/), [AnimeAV1](https://animeav1.com/), [MonosChinos](https://monoschinos.st/) |
| English only | [Animegg](https://www.animegg.org/), [Animeflix.app](https://animeflix.app/), [AnimeHeaven](https://animeheaven.me/), [AniZone](https://anizone.to/), [animepahe](https://animepahe.pw/), [Aniyan](https://aniyan.to/), [Gotaku](https://gotaku.to/), [Miruro](https://miruro.moe/), [Anidap](https://anidap.lol/) |

Drag the six dots on the right of a provider to move it. With the menu open, you can also highlight a provider with the arrow keys and press **Alt + ↑** or **Alt + ↓**. MyAnime saves the order in your browser separately for each language. The same order applies to the toolbar, Settings and individual anime menus. Reordering keeps your selected provider.

Both menus also offer [JustWatch](https://www.justwatch.com/), [YouTube](https://www.youtube.com/), [Google](https://www.google.com/) and [DuckDuckGo](https://duckduckgo.com/). DuckDuckGo appears as **I'm feeling ducky** in English and **Voy a tener suerte** in Spanish.

Some links open an episode directly. Others open a series page or search results. Anidap uses AniList IDs, so MyAnime asks AniList for the ID when you open an episode and falls back to a search. Services may require sign-in, a subscription or a browser check.

## Development

See the [setup, testing and deployment guide](src/README.md).

## Contact

_Your favourite provider is not listed here? Please, open an issue [here](http://github.com/Carleslc/MyAnime/issues) and we will add it!_

Open an issue too if you have any doubt, advice or you want to report about something broken.

### Disclaimer

This website does not host any video, it is a client-side website, just linking and sharing content from non-affiliated external providers.

Official providers like Crunchyroll or Netflix are recommended. Use other providers at your own risk.

<p align="center">
  <br>
  <img src="public/chibi.png">
</p>

<p align="center">
  <i>Enjoy!</i>
</p>
