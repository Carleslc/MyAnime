import { afterEach, expect, it, vi } from 'vitest';
import { listNotification, statusNotification } from '@/model/catalogue';
import { createListEditor } from '@/model/listEditor';

function setup(current = { status: 'watching', num_episodes_watched: 3 }) {
  const anime = { id: 21, num_episodes: 24, my_list_status: current };
  const persist = vi.fn(async ({ status, episodes }) => ({ status, num_episodes_watched: episodes }));
  const saved = vi.fn();
  const editor = createListEditor(anime, persist, saved);
  return { anime, persist, saved, editor };
}

afterEach(() => vi.useRealTimers());

it('adds an unlisted series only after an explicit status selection', async () => {
  const { editor, persist, anime } = setup(null);
  expect(editor.status).toBeNull();
  await editor.flush();
  expect(persist).not.toHaveBeenCalled();
  await editor.changeStatus('watching');
  expect(persist).toHaveBeenCalledWith({ anime, status: 'watching', episodes: 0 });
  await editor.flush();
  expect(persist).toHaveBeenCalledOnce();
});

it('sends the total on completion and keeps personal dates', async () => {
  const { editor, persist, anime } = setup({ status: 'on_hold', num_episodes_watched: 5, start_date: '2025-01-03' });
  await editor.changeStatus('completed');
  expect(persist).toHaveBeenCalledWith({ anime, status: 'completed', episodes: 24 });
  expect(editor.completedWithTotal).toBe(true);
  expect(anime.my_list_status.start_date).toBe('2025-01-03');
});

it('saves once exactly one second after the last digit without needing blur', async () => {
  vi.useFakeTimers();
  const { editor, persist, saved } = setup();
  editor.changeEpisodes('1');
  await vi.advanceTimersByTimeAsync(500);
  editor.changeEpisodes('12');
  await vi.advanceTimersByTimeAsync(999);
  expect(persist).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(persist).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ episodes: 12 }));
  expect(saved).toHaveBeenCalledExactlyOnceWith(null, 12);
});

it('flushes immediately on blur, Enter or navigation without duplicate writes', async () => {
  vi.useFakeTimers();
  const { editor, persist } = setup();
  editor.changeEpisodes('7');
  await Promise.all([editor.flush(), editor.flush()]);
  await vi.runAllTimersAsync();
  expect(persist).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ episodes: 7 }));
});

it.each(['', null, '-1', '1.5', '25', '24'])('does not send invalid progress %s', async (value) => {
  const { editor, persist } = setup();
  editor.changeEpisodes(value);
  await editor.flush();
  expect(editor.valid).toBe(false);
  expect(persist).not.toHaveBeenCalled();
});

it('serializes changes and keeps the latest edit while a save is in flight', async () => {
  const { editor, persist, saved, anime } = setup();
  const slow = Promise.withResolvers();
  persist.mockReturnValueOnce(slow.promise);
  const saving = editor.changeStatus('on_hold');
  editor.changeEpisodes('7');
  editor.changeStatus('watching');
  expect(persist).toHaveBeenCalledOnce();
  slow.resolve({ status: 'on_hold', num_episodes_watched: 3 });
  await saving;
  expect(persist).toHaveBeenCalledTimes(2);
  expect(anime.my_list_status).toMatchObject({ status: 'watching', num_episodes_watched: 7 });
  expect(saved).toHaveBeenCalledOnce();
  expect(editor.saving).toBe(false);
});

it('restores confirmed values on failed writes', async () => {
  const { editor, persist, saved } = setup();
  persist.mockResolvedValueOnce(undefined);
  await editor.changeStatus('completed');
  expect(editor.status).toBe('watching');
  expect(editor.episodes).toBe(3);
  expect(saved).not.toHaveBeenCalled();
});

it('discards pending edits when the user changes', async () => {
  vi.useFakeTimers();
  const { editor, persist } = setup();
  editor.changeEpisodes('4');
  editor.dispose();
  await vi.runAllTimersAsync();
  expect(persist).not.toHaveBeenCalled();
});

it('does not send partial digits when a previous request completes mid-edit', async () => {
  vi.useFakeTimers();
  const { editor, persist } = setup();
  const slow = Promise.withResolvers();
  persist.mockReturnValueOnce(slow.promise);
  const saving = editor.changeStatus('on_hold');
  editor.flush();
  editor.changeEpisodes('1');
  slow.resolve({ status: 'on_hold', num_episodes_watched: 3 });
  await saving;
  expect(persist).toHaveBeenCalledOnce();
  editor.changeEpisodes('13');
  await vi.runAllTimersAsync();
  expect(persist).toHaveBeenLastCalledWith(expect.objectContaining({ episodes: 13 }));
});

it('steps within the episode range and saves the total when completed', async () => {
  vi.useFakeTimers();
  const { editor, persist } = setup({ status: 'watching', num_episodes_watched: 0 });
  editor.stepEpisodes(-1);
  expect(editor.episodes).toBe(0);
  editor.stepEpisodes(1);
  editor.stepEpisodes(1);
  editor.stepEpisodes(-1);
  await vi.advanceTimersByTimeAsync(1000);
  expect(persist).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ episodes: 1 }));
  editor.changeEpisodes(23);
  editor.stepEpisodes(1);
  editor.stepEpisodes(1);
  expect(editor.episodes).toBe(24);
  await editor.changeStatus('completed');
  editor.stepEpisodes(-1);
  await vi.runAllTimersAsync();
  expect(editor.episodes).toBe(24);
  expect(persist).toHaveBeenCalledTimes(2);
  expect(persist).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'completed', episodes: 24 }));
});

it('removes only after a pending write and never re-adds on blur or navigation', async () => {
  vi.useFakeTimers();
  const { editor, persist, anime } = setup();
  const slow = Promise.withResolvers();
  persist.mockReturnValueOnce(slow.promise);
  const remove = vi.fn().mockResolvedValue(true);
  editor.changeStatus('on_hold');
  editor.changeEpisodes(7);
  const removing = editor.remove(remove);
  expect(remove).not.toHaveBeenCalled();
  await editor.flush();
  slow.resolve({ status: 'on_hold', num_episodes_watched: 3 });
  expect(await removing).toBe(true);
  await vi.runAllTimersAsync();
  await editor.flush();
  expect(persist).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledExactlyOnceWith(anime.id);
  expect(anime.my_list_status).toBeUndefined();
  expect(editor.status).toBeNull();
  expect(editor.episodes).toBe(0);
  await editor.changeStatus('watching');
  expect(editor.status).toBe('watching');
});

it('keeps the previous progress if removal fails and ignores unlisted titles', async () => {
  const remove = vi.fn().mockResolvedValue(false);
  const { editor } = setup();
  await editor.remove(remove);
  expect(editor.status).toBe('watching');
  expect(editor.episodes).toBe(3);
  await setup(null).editor.remove(remove);
  expect(remove).toHaveBeenCalledOnce();
});

it('reserves the green check for a confirmed transition to completed', async () => {
  const { editor, saved } = setup();
  await editor.changeStatus('on_hold');
  await editor.changeStatus('completed');
  await editor.changeStatus('watching');
  editor.changeEpisodes(1);
  await editor.flush();
  expect(saved.mock.calls).toEqual([['on_hold', 3], ['completed', 24], ['watching', 1]]);
  expect(listNotification('removed')).toEqual({ message: 'removed', color: 'primary' });
});

it.each([
  ['watching', 'watching', 'visibility'],
  ['on_hold', 'onHold', 'pause'],
  ['plan_to_watch', 'planToWatch', 'watch_later'],
  ['dropped', 'dropped', 'cancel'],
  ['completed', 'completed', 'library_add_check'],
])('shows the localized %s status and icon', (status, key, icon) => {
  const t = (id, args) => id === 'statusChanged' ? args.title + ' ' + args.status : id;
  expect(statusNotification(t, 'Test', status)).toEqual({
    message: 'Test status.' + key,
    color: status === 'completed' ? 'positive' : 'primary',
    icon,
  });
});
