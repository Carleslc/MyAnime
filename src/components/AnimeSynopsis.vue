<template>
  <div class="synopsis-heading row items-center justify-between">
    <h2>{{ $t('catalogue.synopsis') }}</h2>
    <template v-if="language === 'es'">
      <q-btn
        v-if="external"
        flat dense no-caps
        icon="translate"
        icon-right="open_in_new"
        :label="$t($q.screen.width < 400 ? 'catalogue.translate' : 'catalogue.googleTranslate')"
        :aria-label="$t('catalogue.googleTranslate')"
        :title="$t('catalogue.googleTranslate')"
        draggable="false"
        :href="googleUrl"
        target="_blank"
        rel="noopener noreferrer"
      />
      <q-btn
        v-else
        flat dense no-caps
        icon="translate"
        :loading="loading"
        :label="$t(showTranslation ? 'catalogue.original' : 'catalogue.translate')"
        @click="toggleTranslation"
      />
    </template>
  </div>
  <div v-if="downloading || failed" class="text-caption muted q-mb-sm" role="status">
    {{ $t(failed ? 'catalogue.translationFailed' : 'catalogue.downloadLanguage') }}
  </div>
  <p class="synopsis" :lang="showTranslation ? 'es' : 'en'" :aria-busy="loading">
    {{ showTranslation ? translation : text }}
  </p>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { translateSynopsis } from '@/model/synopsis';

const props = defineProps({
  language: { type: String, required: true },
  text: { type: String, required: true },
  titles: { type: Array, required: true },
});
const controller = new AbortController();
const { signal } = controller;
const translation = ref('');
const showTranslation = ref(false);
const downloading = ref(false);
const loading = ref(false);
const failed = ref(false);
const external = computed(() => failed.value || !window.Translator?.create);
const googleUrl = computed(() => {
  const params = new URLSearchParams({ sl: 'en', tl: 'es', text: props.text, op: 'translate' });
  return 'https://translate.google.com/?' + params;
});

onBeforeUnmount(() => controller.abort());

async function toggleTranslation() {
  if (loading.value) return;
  if (translation.value) {
    showTranslation.value = !showTranslation.value;
    return;
  }
  loading.value = true;
  let translator;
  try {
    translator = await window.Translator.create({
      sourceLanguage: 'en',
      targetLanguage: 'es',
      signal,
      monitor(monitor) {
        monitor.addEventListener(
          'downloadprogress',
          ({ loaded }) => {
            downloading.value = loaded < 1;
          },
          { signal },
        );
      },
    });
    downloading.value = false;
    translation.value = await translateSynopsis(props.text, (line) => translator.translate(line, { signal }), props.titles);
    showTranslation.value = Boolean(translation.value.trim());
    failed.value = !showTranslation.value;
  } catch {
    if (!signal.aborted) failed.value = true;
  } finally {
    translator?.destroy();
    downloading.value = loading.value = false;
  }
}
</script>

<style lang="scss">
.anime-details {
  .synopsis-heading {
    margin: 18px 0 8px;
    gap: 4px 8px;
    h2 {
      margin: 0;
    }
    .q-btn {
      min-height: 34px;
      padding: 4px 10px;
      border-radius: 8px;
      background: rgba(white, 0.1);
      .q-icon {
        font-size: 19px;
      }
      .q-btn__content > span {
        font-size: 0.875rem;
      }
    }
  }
  .synopsis {
    line-height: 1.65;
    white-space: pre-line;
    color: rgba(white, 0.9);
  }
}
</style>
