<template>
  <div v-if="!signedIn && api.connect && (userFetched || !isLoading)" class="text-white text-center q-py-md">
    <div>{{ $t(userFetched ? 'publicList' : 'publicSearch', { api: api.name }) }}</div>
    <q-btn flat no-caps icon="login" :disable="isLoading" :label="$t('connect', { api: api.name })" @click="setAuthNeeded(true)" />
  </div>
  <q-infinite-scroll
    :key="status"
    :disable="!hasUsername || !isFetched"
    class="anime-container"
    :offset="1000"
    @load="loadMoreAnimes"
  >
    <anime-episode v-for="anime in animesFilterByStatus" :key="anime.mediaId || anime.id" :anime="anime" />
    <template v-slot:loading>
      <div class="column full-height justify-center items-center">
        <q-spinner-dots color="primary" size="64px" />
      </div>
    </template>
  </q-infinite-scroll>
</template>

<script>
import { mapState, mapGetters, mapActions, mapMutations } from 'vuex';

export default {
  computed: {
    ...mapState('store', ['status', 'api', 'signedIn', 'userFetched']),
    ...mapGetters('store', ['animesFilterByStatus', 'isLoading', 'isFetched', 'hasUsername']),
  },
  methods: {
    ...mapMutations('store', ['setAuthNeeded']),
    ...mapActions('store', ['fetchMoreAnimes']),
    async loadMoreAnimes(index, done) {
      if (this.api.hasError) {
        done(true);
      } else if (this.isLoading) {
        done();
      } else {
        const hasMore = await this.fetchMoreAnimes();
        done(!hasMore || this.api.hasError);
      }
    },
  },
};
</script>
