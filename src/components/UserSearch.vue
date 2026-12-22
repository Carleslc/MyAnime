<template>
  <q-form @submit="searchUserInput">
    <q-input
      v-model="input"
      dark
      dense
      standout
      :aria-label="$t('username')"
      :placeholder="$t('searchPlaceholder')"
      class="user-search"
      @keydown.down.stop
    >
      <template v-slot:prepend>
        <span class="prefix">@</span>
        <q-tooltip
          anchor="center right"
          self="center left"
          transition-show="fade"
          transition-hide="fade"
          :offset="[0, 0]"
        >
          {{ api.profileUrl }}
        </q-tooltip>
      </template>
      <template v-slot:append>
        <q-btn
          :flat="username === input || !filled"
          :loading="isLoading"
          :disable="!filled"
          icon="search"
          :aria-label="$t('searchUser')"
          type="submit"
          @click.prevent="searchUserInput"
        />
      </template>
    </q-input>
  </q-form>
</template>

<script>
import { isBlank, trim } from '@/utils/strings';
import { mapState, mapGetters, mapActions } from 'vuex';

export default {
  props: {
    autoLoad: Boolean,
  },
  emits: ['search'],
  data() {
    return {
      input: '',
    };
  },
  computed: {
    ...mapState('store', ['username', 'api']),
    ...mapGetters('store', ['isLoading', 'hasUsername']),
    filled() {
      return !isBlank(this.input);
    },
  },
  watch: {
    username() {
      if (this.username !== this.input) {
        this.input = this.username;
      }
    },
  },
  created() {
    this.input = this.username;
    if (this.autoLoad && this.hasUsername) this.searchUserInput();
  },
  methods: {
    ...mapActions('store', ['searchUser']),
    searchUserInput() {
      if (!this.filled || this.isLoading) return;
      this.searchUser(trim(this.input));
      this.$emit('search');
    },
  },
};
</script>
