// Never pass paragraph breaks to the model. Some translators collapse them into spaces.
export async function translateSynopsis(text, translate) {
  const parts = text.split(/(\r\n|\n|\r)/);
  for (let i = 0; i < parts.length; i += 2) {
    const line = parts[i].trim();
    if (!line) continue;
    const translated = await translate(line);
    if (!translated.trim()) throw new Error('Empty translation');
    parts[i] = parts[i].replace(line, () => translated.trim());
  }
  return parts.join('');
}
