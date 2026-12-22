import { createApp } from 'vue';
import { Quasar, LocalStorage, Notify } from 'quasar';
import '@quasar/extras/roboto-font/roboto-font.css';
import '@quasar/extras/material-icons/material-icons.css';
import 'quasar/src/css/index.sass';
import './css/app.scss';
import App from './App.vue';
import translations, { i18n, languagePacks } from './boot/i18n';
import components from './boot/components';
import router from './router';
import store from './store';

createApp(App)
  .use(Quasar, { plugins: { LocalStorage, Notify }, lang: languagePacks[i18n.locale.value] })
  .use(translations)
  .use(store)
  .use(router)
  .use(components)
  .mount('#q-app');
