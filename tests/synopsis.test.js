import { expect, it, vi } from 'vitest';
import { titleVariants, translateSynopsis } from '@/model/synopsis';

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

it('preserves franchise names when the synopsis uses the shorter title', async () => {
  const titles = titleVariants({ title: 'One Piece Film: God Valley' });
  const translate = vi.fn(async () => 'Decimosexta película de MyAnime 0.');
  expect(await translateSynopsis('Sixteenth One Piece movie.', translate, titles)).toBe('Decimosexta película de One Piece.');
  expect(translate).toHaveBeenCalledWith('Sixteenth movie of MYANIME0.');
});

it('does not replace a title inside another word', async () => {
  const translate = vi.fn(async () => 'Pieza');
  await translateSynopsis('Pieces', translate, ['Piece']);
  expect(translate).toHaveBeenCalledWith('Pieces');
});
