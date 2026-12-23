import { expect, it, vi } from 'vitest';
import { translateSynopsis } from '@/model/synopsis';

it('preserves breaks, blank lines, indentation and source attribution even if the translator collapses whitespace', async () => {
  const source = 'First paragraph.\n\nSecond paragraph.\r\n  More.\r\n\r\n(Source: MAL News)\n';
  const translate = vi.fn(async (line) => line.replace(/\s+/g, ' ').toUpperCase());
  expect(await translateSynopsis(source, translate)).toBe(
    'FIRST PARAGRAPH.\n\nSECOND PARAGRAPH.\r\n  MORE.\r\n\r\n(SOURCE: MAL NEWS)\n',
  );
  expect(translate).toHaveBeenCalledTimes(4);
});

it('does not silently drop a paragraph on an incomplete translation', async () => {
  await expect(translateSynopsis('Intro\n\nStory', async (line) => line === 'Intro' ? 'Inicio' : '')).rejects.toThrow();
});
