<template>
  <q-dialog v-model="authNeeded" persistent>
    <q-card style="min-width: 300px;">
      <q-form @submit="setPassword">
        <q-card-section class="row justify-between items-center">
          <div class="text-h5 text-bold">{{ $t('login') }}</div>
          <a :href="api.homeUrl" target="_blank">
            <q-avatar rounded size="lg">
              <img :src="api.image" />
            </q-avatar>
          </a>
        </q-card-section>

        <q-card-section class="q-pt-none">
          <div>
            {{ $t('loginDescription', { api: api.name }) }}
          </div>
        </q-card-section>

        <q-card-section class="q-pt-none column">
          <q-input
            v-model="username"
            dense
            :placeholder="$t('username')"
            :rules="[(val) => !isBlank(val) || $t('required.username')]"
          />
          <q-input
            v-model="password"
            dense
            autofocus
            type="password"
            :placeholder="$t('password')"
            :rules="[(val) => !isBlank(val) || $t('required.password')]"
          />
        </q-card-section>

        <q-card-section class="q-py-none text-grey-6">
          <span class="q-mr-sm">{{ $t('notRegisteredYet') }}</span>
          <a :href="api.registerUrl" target="_blank" class="link link-underline">{{ $t('registerHere') }}</a>
        </q-card-section>

        <i18n-t
          scope="global"
          v-if="api.setPasswordUrl"
          keypath="noPassword"
          tag="div"
          class="q-px-md q-pt-md text-italic text-grey-6"
        >
          <a :href="api.setPasswordUrl" target="_blank" class="link link-underline">{{ $t('accountSettings') }}</a>
        </i18n-t>

        <q-card-actions align="right" class="text-primary">
          <q-btn v-if="!isLoading" v-close-popup flat color="grey" :label="$t('cancel')" />
          <q-btn flat color="primary" type="submit" :label="$t('login')" :disable="!isValid" :loading="isLoading" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script>
import { isBlank, trim } from '@/utils/strings';
import { mapState, mapGetters, mapActions, mapMutations } from 'vuex';
import { mapFields } from 'vuex-map-fields';

export default {
  data() {
    return {
      username: '',
      password: '',
    };
  },
  computed: {
    ...mapState('store', {
      currentUsername: (state) => state.username,
    }),
    ...mapState('store', ['api']),
    ...mapFields('store', ['authNeeded']),
    ...mapGetters('store', ['isLoading']),
    isValid() {
      return !isBlank(this.password) && !isBlank(this.username);
    },
  },
  watch: {
    currentUsername() {
      this.username = this.currentUsername;
      this.password = '';
    },
  },
  created() {
    this.username = this.currentUsername;
  },
  methods: {
    ...mapActions('store', ['login', 'searchUser']),
    ...mapMutations('store', ['setAuthNeeded']),
    isBlank,
    async setPassword() {
      const username = trim(this.username);
      const success = await this.login({ username, password: this.password });
      this.password = '';
      if (!success) return;
      this.setAuthNeeded(false);
      await this.searchUser(username);
    },
  },
};
</script>
