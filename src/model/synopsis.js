// A synopsis often uses the franchise name instead of the full film or season title.
export function titleVariants(anime) {
  const alt = anime.alternative_titles;
  const titles = [anime.title, alt?.en, ...(alt?.synonyms || [])].filter(Boolean);
  const variants = new Set(titles);
  for (const title of titles) {
    const [base] = title.split(/: |\s+(?:film|movie|season|\d+(?:st|nd|rd|th) season)\b/i);
    if (base.length >= 4) variants.add(base);
  }
  return [...variants].filter((title) => title.length >= 4).sort((a, b) => b.length - a.length);
}

async function translateLine(line, translate, titles) {
  const protectedNames = [];
  let input = line;
  for (const name of titles) {
    if (!input.includes(name)) continue;
    const marker = 'MYANIME' + protectedNames.length;
    const updated = input.replaceAll(name, (match, index) => {
      const before = input[index - 1] || '';
      const after = input[index + match.length] || '';
      return /[\p{L}\p{N}]/u.test(before + after) ? match : marker;
    });
    if (updated === input) continue;
    input = updated;
    protectedNames.push(name);
  }
  // In MAL's short film descriptions, keep the ordinal next to the noun it qualifies.
  input = input.replace(/^([\w-]+(?:th|st|nd|rd)) (MYANIME\d+) movie\.$/i, '$1 movie of $2.');
  let result = await translate(input);
  for (const [index, name] of protectedNames.entries()) {
    const marker = new RegExp('MYANIME\\s*' + index + '(?!\\d)', 'gi');
    // Never show a mangled placeholder if the model changed the marker.
    if (!marker.test(result)) return translate(line);
    result = result.replace(marker, () => name);
  }
  return result;
}

// Never pass paragraph breaks to the model. Some translators collapse them into spaces.
export async function translateSynopsis(text, translate, titles = []) {
  const parts = text.split(/(\r\n|\n|\r)/);
  for (let i = 0; i < parts.length; i += 2) {
    const line = parts[i].trim();
    if (!line) continue;
    const translated = await translateLine(line, translate, titles);
    if (!translated.trim()) throw new Error('Empty translation');
    parts[i] = parts[i].replace(line, () => translated.trim());
  }
  return parts.join('');
}
