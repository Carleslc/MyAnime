<template>
  <q-card>
    <q-card-section class="row items-center no-wrap q-py-sm">
      <a :href="animeUrl" target="_blank" class="link text-center text-h6">{{ title }}</a>
      <q-space />
      <q-btn v-close-popup icon="close" flat round dense color="grey" class="q-ml-md" />
    </q-card-section>
    <q-separator />
    <q-card-section>
      <div v-if="anime.watchStartDate">{{ $t('watchStartDate', { date: date(anime.watchStartDate) }) }}</div>
      <div v-if="anime.watchFinishDate">{{ $t('watchFinishDate', { date: date(anime.watchFinishDate) }) }}</div>
      <q-list class="column">
        <div class="row">
          <q-item-section>
            <q-item-label header class="q-pt-none q-px-sm">{{ $t('selectProvider') }}</q-item-label>
            <provider-select
              :model-value="provider"
              options-dense
              standout="filter-options"
              :tooltip="false"
              @update:model-value="updateProvider"
            />
          </q-item-section>
        </div>
        <div v-if="anime.titles.length > 1" class="row">
          <q-item-section>
            <q-item-label header class="q-px-sm">{{ $t('selectTitle') }}</q-item-label>
            <title-select :model-value="title" :titles="anime.titles" @update:model-value="updateTitle" />
          </q-item-section>
        </div>
      </q-list>
    </q-card-section>
    <q-separator />
  </q-card>
</template>

<script>
import { mapState, mapGetters, mapMutations } from 'vuex';
import { formatDate } from '@/model/catalogue';

export default {
  props: {
    anime: {
      type: Object,
      required: true,
    },
  },
  computed: {
    ...mapState('store', {
      language: 'language',
      animeUrl({ api }) {
        return api.animeUrl(this.anime);
      },
    }),
    ...mapGetters('store', ['providerByAnimeTitle', 'titleByAnimeId']),
    provider() {
      return this.providerByAnimeTitle(this.title);
    },
    title() {
      return this.titleByAnimeId(this.anime.id) || this.anime.title;
    },
  },
  methods: {
    ...mapMutations('store', ['setProviderByTitle', 'setAlternativeTitle']),
    date(value) {
      return formatDate(value, this.language);
    },
    updateProvider(provider) {
      this.setProviderByTitle({
        title: this.title,
        provider,
      });
    },
    updateTitle(title) {
      this.setAlternativeTitle({
        anime: this.anime,
        title,
      });
    },
  },
};
</script>
