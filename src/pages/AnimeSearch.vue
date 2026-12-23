<template>
  <section class="catalogue-search">
    <q-form class="search-bar" role="search" @submit="submit">
      <q-input
        v-model="input"
        type="search"
        dark
        standout="bg-secondary text-white"
        :autofocus="!query"
        clearable
        maxlength="128"
        :aria-label="$t('catalogue.placeholder')"
        :placeholder="$t('catalogue.placeholder')"
        @clear="clearSearch"
        @keydown.down.stop
      >
        <template #append>
          <q-btn
            flat
            type="submit"
            icon="search"
            @click.prevent="submit"
            :aria-label="$t('catalogue.search')"
            :disable="!valid"
          />
        </template>
      </q-input>
    </q-form>
    <p v-if="!query || (input && !valid)" class="search-hint text-center q-mt-md">{{ $t('catalogue.hint') }}</p>
    <q-infinite-scroll
      v-if="items.length || (matches && catalogue.more)"
      :key="query"
      :offset="600"
      :disable="failed || !catalogue.more"
      @load="loadMore"
    >
      <div class="anime-container">
        <router-link
          v-for="anime in items"
          :key="anime.id"
          draggable="false"
          :to="{ name: 'anime', params: { id: anime.id } }"
          class="search-result"
        >
          <q-img :src="anime.main_picture?.medium || '/chibi.png'" :ratio="0.7" alt="" spinner-color="white" />
          <div v-if="anime.mean" class="result-score">
            <q-icon name="star" color="amber" size="16px" /> {{ anime.mean }}
          </div>
          <div class="result-caption absolute-bottom">
            <span v-if="anime.my_list_status?.status" class="result-status">
              <q-icon :name="statusIcons[anime.my_list_status.status]" size="16px" />
              {{ $t('status.' + statusKey(anime.my_list_status.status)) }}
            </span>
            <strong class="ellipsis-2-lines" :title="title(anime)">{{ title(anime) }}</strong>
            <div class="text-caption result-meta">{{ metadata(anime) }}</div>
          </div>
        </router-link>
      </div>
    </q-infinite-scroll>
    <div class="text-center text-white q-my-lg" role="status">
      <q-spinner-dots v-if="loading" size="48px" />
      <template v-else-if="failed">
        <p class="text-center">{{ $t('catalogue.failed') }}</p>
        <q-btn outline :label="$t('catalogue.retry')" @click="load" />
      </template>
      <span v-else-if="query && !items.length && !catalogue?.more">{{ $t('catalogue.empty') }}</span>
    </div>
  </section>
</template>

<script>
import { mapState, mapGetters, mapMutations } from 'vuex';
import { formatType, statusIcons, statusKey } from '@/model/catalogue';
import { visibleRating } from '@/model/filters';
import { AuthenticationNeededException } from '@/utils/errors';

export default {
  data: () => ({ input: '', loading: false, failed: false, request: 0, statusIcons }),
  computed: {
    ...mapState('store', ['api', 'catalogue', 'userFetched', 'username', 'showRx']),
    ...mapGetters('store', ['titleByAnimeId']),
    query() {
      const q = this.$route.query.q;
      return typeof q === 'string' && q.trim().length >= 3 ? q.trim().slice(0, 128) : '';
    },
    valid() {
      return (this.input || '').trim().length >= 3;
    },
    matches() {
      return this.catalogue?.query === this.query && this.catalogue.personal === this.userFetched;
    },
    results() {
      return this.matches ? this.catalogue.items : [];
    },
    items() {
      return this.results.filter((anime) => visibleRating(anime, this.showRx));
    },
  },
  watch: {
    query: {
      immediate: true,
      handler(query) {
        this.input = query;
        this.reset();
      },
    },
    userFetched: 'reset',
    username: 'reset',
  },
  beforeUnmount() {
    this.request++;
  },
  methods: {
    statusKey,
    ...mapMutations('store', ['setCatalogue', 'setAuthNeeded']),
    title(anime) {
      return this.titleByAnimeId(anime.id) || anime.title;
    },
    metadata(anime) {
      return [
        formatType(anime.media_type, this.$t),
        anime.start_date?.slice(0, 4),
        anime.num_episodes ? this.$t('catalogue.episodes', { n: anime.num_episodes }) : '',
      ]
        .filter(Boolean)
        .join(' · ');
    },
    clearSearch() {
      this.setCatalogue(null);
      this.$router.replace({ name: 'search' });
    },
    submit() {
      if (!this.valid) return;
      const q = this.input.trim();
      if (q === this.query && this.failed) return this.load();
      this.$router.replace({ name: 'search', query: { q } });
    },
    reset() {
      this.request++;
      this.loading = this.failed = false;
      if (this.query && !this.matches) this.load();
    },
    async loadMore(index, done) {
      await this.load();
      done(!this.catalogue?.more);
    },
    async load() {
      if (this.loading) return;
      const request = ++this.request;
      const offset = this.matches ? this.catalogue.offset : 0;
      this.loading = true;
      try {
        const { items, more } = await this.api.searchAnime(this.query, offset);
        if (request !== this.request) return;
        this.failed = false;
        const results = new Map([...this.results, ...items].map((item) => [item.id, item]));
        this.setCatalogue({
          query: this.query,
          personal: this.userFetched,
          items: [...results.values()],
          offset: offset + items.length,
          more: more && results.size > this.results.length,
        });
      } catch (error) {
        if (request !== this.request) return;
        if (error instanceof AuthenticationNeededException) this.setAuthNeeded(true);
        this.failed = true;
      } finally {
        if (request === this.request) this.loading = false;
      }
    },
  },
};
</script>

<style lang="scss">
.catalogue-search {
  padding-bottom: 48px;
  .search-bar {
    max-width: 760px;
    margin: 0 auto 16px;
    .q-field--standout .q-field__control {
      padding-inline: 20px 0;
    }
    .q-field__native {
      font-size: 1.125rem;
    }
    .q-field__focusable-action {
      margin-right: 10px;
    }
    .q-btn {
      height: 100%;
      padding-inline: 20px;
      border-radius: 0 4px 4px 0;
    }
  }
  .search-hint {
    color: rgba(white, 0.65);
  }
  .search-result {
    position: relative;
    min-width: 0;
    border-radius: 12px;
    background: $primary;
    color: white;
    text-decoration: none;
    overflow: hidden;
    &:focus-visible,
    &:hover {
      outline: 3px solid $accent;
    }
    .result-score,
    .result-status {
      font-size: 0.8rem;
      padding: 3px 8px;
      border-radius: 6px;
    }
    .result-score {
      position: absolute;
      left: 8px;
      top: 8px;
      background: rgba(black, 0.72);
    }
    .result-status {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
      margin-bottom: 6px;
      background: $secondary;
    }
    .result-caption {
      padding: 52px 12px 12px;
      background: linear-gradient(transparent, rgba(black, 0.76) 52px, rgba(black, 0.94));
      text-shadow: 0 1px 3px black;
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
    .result-meta {
      color: rgba(white, 0.88);
      line-height: 1.35;
      margin-top: 5px;
    }
  }
}
</style>
