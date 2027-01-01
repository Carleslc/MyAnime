<template>
  <q-btn
    flat
    no-caps
    dense
    type="button"
    class="full-width"
    :aria-label="$t('tracker') + ' · ' + api.name"
    :disable="isLoading"
    @keydown.down.stop
  >
    <q-avatar rounded size="25px"><img :src="api.image" alt="" /></q-avatar>
    <span class="q-ml-sm">{{ api.name }}</span>
    <q-icon name="arrow_drop_down" size="20px" />
    <q-menu auto-close>
      <q-list style="min-width: 205px">
        <q-item-label header>{{ $t('tracker') }}</q-item-label>
        <q-item v-for="name in trackers" :key="name" clickable :active="api.name === name" @click="switchTracker(name)">
          <q-item-section avatar>
            <q-avatar rounded size="26px"><img :src="images[name]" alt="" /></q-avatar>
          </q-item-section>
          <q-item-section>{{ name }}</q-item-section>
          <q-item-section v-if="api.name === name" side><q-icon name="check" color="secondary" /></q-item-section>
        </q-item>
        <q-separator />
        <q-item clickable @click="signedIn ? signOut() : setAuthNeeded(true)">
          <q-item-section avatar><q-icon :name="signedIn ? 'logout' : 'login'" /></q-item-section>
          <q-item-section>{{ $t(signedIn ? 'logout' : 'login') }}</q-item-section>
        </q-item>
      </q-list>
    </q-menu>
    <q-tooltip>{{ $t('tracker') }} · {{ api.name }}</q-tooltip>
  </q-btn>
</template>

<script>
import { mapActions, mapGetters, mapMutations, mapState } from 'vuex';
import { trackers } from '@/api/trackers';

export default {
  setup() {
    return { trackers, images: { MyAnimeList: '/mal.png', AniList: '/anilist.svg', Kitsu: '/kitsu.svg' } };
  },
  computed: {
    ...mapState('store', ['api', 'signedIn']),
    ...mapGetters('store', ['isLoading']),
  },
  methods: {
    ...mapActions('store', ['switchTracker', 'signOut']),
    ...mapMutations('store', ['setAuthNeeded']),
  },
};
</script>
