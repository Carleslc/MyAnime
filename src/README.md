# Developing MyAnime

Use Node 24, Yarn Classic for the Vue 3 / Quasar 2 frontend and npm for the Express API. Run these commands from the repository root.

```sh
nvm use
yarn install --frozen-lockfile
npm ci --prefix backend
npm --prefix backend start
```

In a second terminal, run `yarn dev`. Open **http://localhost:8080/**. The MyAnimeList proxy checks the exact origin and rejects `127.0.0.1` or a different port with HTTP 403. Stop the dev server before running `yarn preview`, which uses the same port for this reason.

Vite proxies `/calendar` to http://127.0.0.1:3000 during development. Netlify serves the same path using `netlify/functions/calendar.mjs`. Both use the calendar implementation in `backend/calendar.js`. Set `VITE_API_URL` before starting Vite or building to use a separate API.

## Tracking services

Public AniList and Kitsu profiles work without additional configuration. Kitsu password sign-in and token refresh go directly to Kitsu. The app stores tokens by service in browser storage. The existing MyAnimeList session and username carry over on the first visit.

To enable editing on AniList, [register an application](https://anilist.co/settings/developer) with the exact root URL of the site as its redirect URL. For development, use `http://localhost:8080/`. For a deployed site use its HTTPS root URL. Use separate registrations for different origins.

Set `ANILIST_CLIENT_ID` to the public numeric client ID in `.env.local` for development or in the deployment build environment. Restart Vite or rebuild after changing it. Keep client secrets out of the frontend. The browser uses [AniList’s implicit grant](https://docs.anilist.co/guide/auth/implicit), verifies the one-time state and removes the returned fragment before routing. When the token expires the user must authorize again.

Search, details and seasonal data use the MyAnimeList catalogue. AniList and Kitsu use an anonymous catalogue client. Their tokens stay on their respective API clients. List badges and the calendar use AniList’s `idMal` or Kitsu’s `myanimelist/anime` mapping. A list card without a MAL ID opens the original service’s page for details and still supports progress updates. The catalogue editor requires a unique match. Updates and deletions use the active service’s own media and list entry IDs.

## Verification and release

```sh
yarn lint
yarn test
yarn build
yarn preview
```

Tests use fixtures and do not write to any tracking service. The production build replaces the tracked `dist/spa` bundle, including the legacy site under `old/`. Deploy from the repository root so Netlify can publish both the bundle and the calendar function. On other static hosts, deploy the Express API separately and configure `VITE_API_URL` before building.

## Calendar API

The Netlify function requests `https://anime.carleslc.me/calendar` first. If the server is unreachable, still serves the old title-only format or has no upcoming episodes, it fetches the schedule directly from AniList.

Run `npm start` in `backend/` or use `docker compose up` there to include Redis. The server reads `HOST` and `PORT` (default 3000). Set `REDIS_HOST` to enable shared caching, optionally with `REDIS_PORT` and `REDIS_KEY`. Without Redis the service keeps the calendar in memory.

For an existing Docker Compose installation, update the checkout on the server and run these commands from its `backend/` directory. Recreate the application container to install the locked dependencies and load the new code even when the Compose file has not changed.

```sh
docker compose config --quiet
docker compose up -d redis
docker compose up -d --no-deps --force-recreate my-anime
curl --retry 8 --retry-connrefused --retry-delay 3 -fsS http://localhost:3000/calendar
curl -fsS https://anime.carleslc.me/calendar
```

### Subtitle times

Optional. With an [AnimeSchedule](https://animeschedule.net/api/v3/documentation) token, the server adds the English subtitle release to each episode as `subDate`. Tracking cards use it for Crunchyroll, Netflix and Prime Video. Without a token, or if AnimeSchedule is unavailable, those cards use the estimated delays.

1. Create an application in the API tab of your AnimeSchedule account settings and copy its token. Read the [terms](https://animeschedule.net/api-terms-of-use) first. They require a visible credit, which MyAnime shows in **About** when the calendar has subtitle times.
2. Add `ANIMESCHEDULE_TOKEN=<token>` to `backend/.env`, which Git ignores and Docker Compose loads automatically. Never expose it in the frontend or in a `VITE_` variable.
3. Update the server with the commands above and check that the number of subtitle times is not zero. An existing cached calendar can take up to an hour to refresh.

```sh
curl -fsS http://localhost:3000/calendar | grep -o '"subDate"' | wc -l
```

The Netlify function passes on the times from the server. Set the same variable in Netlify only if its AniList fallback should include them too.

The frontend route `/airing` shows seven days starting today in the viewer's time zone. The optional `day=YYYY-MM-DD` query selects a date in that window. Keep `/calendar` reserved for the JSON API.

The **Seasons** view uses `/airing?season=2027-winter`. Both views support `mine=1` for tracking lists and share the type and genre filters saved in Settings. MyAnime requests the selected season from the MyAnimeList catalogue, independently of the weekly API. The four available seasons start with the current quarter in Japan. The app caches seasonal results in memory for an hour and clears them when switching users.

`GET /calendar` returns one entry per MyAnimeList ID and episode with optional `cover`, `type`, `genres`, `isAdult` and `subDate` fields. The server combines AniList adult flags with MyAnimeList Rx ratings and Hentai or Erotica genres for the seasons in the calendar window. If MyAnimeList is unavailable, the calendar still uses AniList flags. Weekly filters prefer MyAnimeList metadata from tracking lists and seasonal results, with AniList as a fallback. If AniList lacks a MyAnimeList link, the backend looks for a unique catalogue match. Unresolved entries keep `malId: null`. A `seriesMalId` links to the parent series without applying the arc’s episode numbering to it. MyAnime matches the ID first. For unlinked entries only, it checks exact titles in order of preference, starting with the user's per-series selection, then the main title, English title, Japanese title and synonyms from MyAnimeList.

```json
{
  "airingAnimes": [
    { "malId": 21, "title": "One Piece", "episode": 835, "date": "2018-05-06T00:30:00.000Z" }
  ]
}
```

The API requests a rolling window from AniList covering the previous and next eight days. It refreshes on demand after one hour, shares simultaneous requests and can serve the previous result for up to 24 hours during an outage. With no usable result it returns HTTP 503. The app can use the Japanese broadcast time for a dated premiere. It never counts weeks since the premiere to infer which episodes have aired.

## Providers

Edit `src/model/providers/index.js` and place provider icons in `public/icons/`. The selector and About dialog use the same registry. Labels are persisted in local preferences. The original MyAnimeList preference represents the active tracker so saved selections and custom ordering survive service changes. A removed provider falls back to the tracking service for the language default and to the user's current default for per-series overrides.
