import { createI18n } from 'vue-i18n';
import { LocalStorage } from 'quasar';
import en from 'quasar/lang/en-US';
import es from 'quasar/lang/es';
import messages from 'src/i18n';

export const languagePacks = { en, es };
const preferred = navigator.language.split('-')[0];
export const browserLanguage = Object.hasOwn(languagePacks, preferred) ? preferred : 'en';
const language = LocalStorage.getItem('language');
const translations = createI18n({
  legacy: false,
  locale: Object.hasOwn(languagePacks, language) ? language : browserLanguage,
  fallbackLocale: 'en',
  messages,
});

export const i18n = translations.global;
export default translations;

export function getLanguageIcon(locale) {
  return { en: '🇬🇧', es: '🇪🇸' }[locale];
}
