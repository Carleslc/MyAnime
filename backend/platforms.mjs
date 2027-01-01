const names = { 'Amazon Prime Video': 'Prime Video', 'Disney Plus': 'Disney+', iQ: 'iQIYI' };

// Official streaming links from AniList, one per platform. Shared by the API and the app.
export function streamingPlatforms(links) {
  const platforms = new Map();
  for (const { site, url, type, isDisabled, icon, color } of links || []) {
    if (type !== 'STREAMING' || isDisabled || !site || !/^https?:\/\//.test(url)) continue;
    const name = names[site] || site;
    if (!platforms.has(name)) platforms.set(name, { name, url: url.replace(/^http:/, 'https:'), icon, color });
  }
  return [...platforms.values()];
}
