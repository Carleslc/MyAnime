<template>
  <q-infinite-scroll
    :key="status"
    :disable="!hasUsername || !isFetched"
    class="anime-container"
    :offset="1000"
    @load="loadMoreAnimes"
  >
    <anime-episode v-for="anime in animesFilterByStatus" :key="anime.id" :anime="anime" />
    <template v-slot:loading>
      <div class="column full-height justify-center items-center">
        <q-spinner-dots color="primary" size="64px" />
      </div>
    </template>
  </q-infinite-scroll>
</template>

<script>
import { mapState, mapGetters, mapActions } from 'vuex';

export default {
  computed: {
    ...mapState('store', ['status', 'api']),
    ...mapGetters('store', ['animesFilterByStatus', 'isLoading', 'isFetched', 'hasUsername']),
  },
  methods: {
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
