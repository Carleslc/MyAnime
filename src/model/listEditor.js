import { reactive } from 'vue';
import { validProgress } from './catalogue';

// One editor per open anime. Only explicit user edits schedule a write.
export function createListEditor(anime, persist, onSaved) {
  let timer;
  let pending;
  let queued = false;
  let disposed = false;
  const total = anime.num_episodes;
  const editor = reactive({
    status: anime.my_list_status?.status ?? null,
    episodes: anime.my_list_status?.num_episodes_watched ?? 0,
    saving: false,
    removing: false,
    get completedWithTotal() {
      return this.status === 'completed' && Boolean(total);
    },
    get valid() {
      return validProgress(this.status, this.episodes, total);
    },
    changeStatus(status) {
      editor.status = status;
      if (editor.completedWithTotal) editor.episodes = total;
      return flush();
    },
    stepEpisodes(delta) {
      if (!editor.status || editor.completedWithTotal) return;
      const count = (editor.episodes ?? 0) + delta;
      editor.changeEpisodes(Math.max(0, Math.min(count, total || Infinity)));
    },
    changeEpisodes(value) {
      editor.episodes = value === '' || value == null ? null : Number(value);
      // The new debounce supersedes any edit waiting behind a slow request.
      queued = false;
      clearTimeout(timer);
      timer = setTimeout(flush, 1000);
    },
    async remove(removeFromList) {
      if (disposed || editor.removing || !anime.my_list_status?.status) return false;
      editor.removing = true;
      queued = false;
      clearTimeout(timer);
      try {
        // Finish a write already sent to MAL before deleting. Never re-add on blur or navigation.
        await pending;
        if (disposed) return false;
        const removed = await removeFromList(anime.id);
        if (!removed || disposed) return false;
        anime.my_list_status = undefined;
        return true;
      } finally {
        editor.removing = false;
        editor.status = anime.my_list_status?.status ?? null;
        editor.episodes = anime.my_list_status?.num_episodes_watched ?? 0;
      }
    },
    flush,
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  });

  function flush() {
    clearTimeout(timer);
    if (disposed || editor.removing || !editor.valid) return;
    if (pending) {
      queued = true;
      return pending;
    }

    const { status, episodes } = editor;
    const current = anime.my_list_status;
    const previousStatus = current?.status;
    if (status === previousStatus && episodes === (current?.num_episodes_watched ?? 0)) return;

    editor.saving = true;
    pending = persist({ anime, status, episodes })
      .then((update) => {
        if (disposed) return;
        if (update) {
          anime.my_list_status = { ...current, num_episodes_watched: episodes, ...update };
        }
        // A slow response must not overwrite edits made while saving.
        if (editor.status !== status || editor.episodes !== episodes) return;
        editor.status = anime.my_list_status?.status ?? null;
        editor.episodes = anime.my_list_status?.num_episodes_watched ?? 0;
        if (update) onSaved(editor.status !== previousStatus ? editor.status : null, editor.episodes);
      })
      .finally(() => {
        pending = null;
        editor.saving = false;
        if (queued) {
          queued = false;
          return flush();
        }
      });
    return pending;
  }

  return editor;
}
