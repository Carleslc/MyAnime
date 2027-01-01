<template>
  <q-btn
    flat
    no-caps
    align="left"
    padding="sm 8px sm 12px"
    type="button"
    class="full-width text-weight-regular"
    :aria-label="$t('tracker') + ' · ' + api.name"
    :disable="isLoading"
    @keydown.down.stop
  >
    <q-avatar rounded size="24px"><img :src="api.image" alt="" /></q-avatar>
    <span style="margin-left: 12px">{{ api.name }}</span>
    <q-space />
    <q-icon name="arrow_drop_down" size="24px" />
    <q-menu auto-close>
      <q-list style="min-width: 205px">
        <q-item-label header>{{ $t('tracker') }}</q-item-label>
        <q-item
          v-for="{ value: name, icon } in trackerOptions"
          :key="name"
          clickable
          :active="api.name === name"
          @click="switchTracker(name)"
        >
          <q-item-section avatar>
            <q-icon :name="icon" size="26px" />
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
import { trackerOptions } from '@/api/trackers';

export default {
  setup() {
    return { trackerOptions };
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
