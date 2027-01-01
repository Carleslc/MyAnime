import { createRouter, createWebHistory } from 'vue-router';
import store from '@/store';
import routes from './routes';
import { takeAniListCallback } from '@/api/AniListTracker';

// Strip OAuth credentials before Vue Router records the initial URL.
let callback = takeAniListCallback();
export function consumeCallback() {
  const result = callback;
  callback = undefined;
  return result;
}

// The three lists share a URL. Returning via a tab also creates a new
// history entry, for which Vue Router has no saved scroll position.
let origin;
let stopRestoring;
function gridKey(route) {
  const { status, username, tracker } = store.state.store;
  if (route.name === 'home') return `${tracker}:${status}:${username}`;
  if (route.name === 'search' || route.name === 'calendar') return `${tracker}:${username}:${route.fullPath}`;
}

// Saving from the details page invalidates the paginated lists. Scroll
// to each newly rendered end so QInfiniteScroll can load the next page.
function restoreList(to, { top, key, count }) {
  const state = store.state.store;
  const listSize = () => state.animes[state.status].length;
  if (!top || listSize() >= count) return;

  stopRestoring = store.watch(
    () => [gridKey(to), listSize(), state.loading],
    () => {
      if (gridKey(to) !== key || state.api.hasError) return stopRestoring();
      if (state.loading) return;
      window.scrollTo(0, top);
      if (window.scrollY >= top - 1 || listSize() >= count || !state.api.hasNext(state.username, state.status)) {
        stopRestoring();
      }
    },
    { flush: 'post' },
  );
}

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to, from, saved) {
    if (from.name === 'anime' && origin && origin.key === gridKey(to)) {
      if (to.name === 'home') restoreList(to, origin);
      return { top: origin.top };
    }
    return saved || { left: 0, top: 0 };
  },
  routes,
});

router.beforeEach((to, from) => {
  stopRestoring?.();
  if (to.name === 'anime' && from.name !== 'anime') {
    const key = gridKey(from);
    const count = store.getters['store/animesFilterByStatus'].length;
    origin = key ? { key, top: window.scrollY, count } : null;
  }
});

export default router;
