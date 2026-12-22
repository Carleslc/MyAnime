const routes = [
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      { name: 'home', path: '', component: () => import('@/pages/Index.vue') },
      { name: 'search', path: 'search', component: () => import('@/pages/AnimeSearch.vue') },
      { name: 'calendar', path: 'airing', component: () => import('@/pages/AnimeCalendar.vue') },
      { name: 'anime', path: 'anime/:id(\\d+)', component: () => import('@/pages/AnimeDetails.vue') },
    ],
  },
];

// Always leave this as last one
routes.push({
  path: '/:pathMatch(.*)*',
  component: () => import('@/pages/Error404.vue')
});

export default routes;
