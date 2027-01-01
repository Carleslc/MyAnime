<template>
  <q-card class="about">
    <q-card-section class="about-header row items-center justify-between no-wrap">
      <div>
        <h1>MyAnime</h1>
        <i18n-t scope="global" keypath="about.description" tag="p" class="q-mb-none">
          <template #api>
            <a :href="api.homeUrl" target="_blank" rel="noopener">{{ api.name }}</a>
          </template>
        </i18n-t>
      </div>
      <q-img src="/chibi.png" width="98px" class="col-auto" alt="" />
    </q-card-section>
    <q-card-section class="about-body">
      <div class="section">
        <h2>{{ $t('about.how.header') }}</h2>
        <q-btn-toggle
          no-caps
          unelevated
          rounded
          class="about-trackers q-mb-md"
          :aria-label="$t('tracker')"
          :model-value="api.name"
          :options="trackerOptions"
          color="grey-2"
          text-color="primary"
          toggle-color="secondary"
          toggle-text-color="white"
          :disable="isLoading"
          @update:model-value="switchTracker"
        />
        <i18n-t scope="global" keypath="about.how.enterYourUsername" tag="div" class="about-start">
          <template #api>{{ api.name }}</template>
          <template #field>
            <user-search @search="$emit('search')" />
          </template>
          <template #lineBreak><br /></template>
        </i18n-t>
        <div class="about-lists row">
          <span v-for="(icon, key) in lists" :key="key">
            <q-icon :name="icon" size="20px" /> {{ $t('status.' + key) }}
          </span>
        </div>
      </div>
      <div class="section">
        <h2>{{ $t('about.features.header') }}</h2>
        <div class="feature-grid">
          <q-card v-for="feature in features" :key="feature.key" flat class="feature">
            <q-avatar
              size="40px"
              color="white"
              :text-color="feature.color || 'primary'"
              class="q--avoid-card-border shadow-1"
            >
              <q-icon :name="feature.icon" size="23px" />
              <q-badge v-if="feature.key === 'next'" floating color="secondary">1</q-badge>
            </q-avatar>
            <div>
              <h3>{{ $t(feature.label) }}</h3>
              <p>{{ $t('about.features.' + feature.key, { api: api.name }) }}</p>
            </div>
          </q-card>
        </div>
        <p class="q-mt-md">{{ $t('about.features.note', { api: api.name }) }}</p>
      </div>
      <div class="section">
        <h2><q-icon name="cast" /> {{ $t('about.providers.header') }}</h2>
        <i18n-t scope="global" keypath="about.providers.intro" tag="p">
          <template #settings><q-icon name="settings" color="secondary" /> {{ $t('settings') }}</template>
        </i18n-t>
        <i18n-t scope="global" keypath="about.providers.order" tag="p">
          <template #handle>
            <q-icon name="drag_indicator" color="secondary" />
          </template>
        </i18n-t>
        <div v-for="(options, group) in providerGroups" :key="group">
          <h3 class="text-subtitle1 text-weight-medium q-mb-xs q-mt-md">{{ $t('about.providers.' + group) }}</h3>
          <ul class="provider-list">
            <li v-for="{ label, value } in options" :key="value.url">
              <a :href="value.url" target="_blank" rel="noopener">
                <img :src="value.icon" alt="" width="22" height="22" />
                {{ label }}
              </a>
            </li>
          </ul>
        </div>
        <p>{{ $t('about.providers.note') }}</p>
        <i18n-t v-if="hasSubtitleTimes" scope="global" keypath="about.providers.subtitles" tag="p">
          <template #source>
            <a href="https://animeschedule.net/" target="_blank" rel="noopener">AnimeSchedule.net</a>
          </template>
        </i18n-t>
      </div>
      <div class="section">
        <h2>{{ $t('about.contact.header') }}</h2>
        <p>
          <i18n-t scope="global" keypath="about.contact.issue" tag="i">
            <template v-slot:issue>
              <a href="http://github.com/Carleslc/MyAnime/issues" target="_blank">{{ $t('here') }}</a>
            </template>
          </i18n-t>
        </p>
        <p class="q-mb-none">{{ $t('about.contact.note') }}</p>
      </div>
      <div class="section">
        <h2>{{ $t('about.disclaimer.header') }}</h2>
        <div v-html="p('about.disclaimer.content')" />
      </div>
    </q-card-section>
    <q-card-actions align="center" class="about-actions bg-white q-pa-none">
      <q-btn v-close-popup flat label="OK" color="secondary" class="full-width" padding="md" />
    </q-card-actions>
  </q-card>
</template>

<script>
import { trackerOptions } from '@/api/trackers';
import { mapState, mapGetters, mapActions } from 'vuex';
import { providersFor } from '@/model/providers';
import { nl2 } from '@/utils/strings';

export default {
  emits: ['search'],
  setup() {
    const lists = { watching: 'visibility', onHold: 'pause', planToWatch: 'watch_later' };
    const features = [
      { key: 'search', label: 'catalogue.search', icon: 'manage_search' },
      { key: 'details', label: 'about.features.detailsTitle', icon: 'info_outline' },
      { key: 'watch', label: 'selectProvider', icon: 'cast' },
      { key: 'schedule', label: 'animeCalendar', icon: 'date_range' },
      { key: 'next', label: 'nextEpisode', icon: 'queue_play_next', color: 'accent' },
      { key: 'finish', label: 'complete', icon: 'library_add_check', color: 'positive' },
      { key: 'filters', label: 'about.features.filtersTitle', icon: 'movie_filter' },
      { key: 'settings', label: 'about.features.settingsTitle', icon: 'settings' },
    ];
    return { lists, features, trackerOptions };
  },
  computed: {
    ...mapGetters('store', ['isLoading', 'resolveProvider']),
    ...mapState('store', ['api', 'language', 'airingAnimes']),
    hasSubtitleTimes() {
      return this.airingAnimes.some(({ subDate }) => subDate);
    },
    providerGroups() {
      const current = providersFor(this.language).map(this.resolveProvider);
      const other = providersFor(this.language === 'es' ? 'en' : 'es').map(this.resolveProvider);
      // Search tools share a home URL but can have different labels in each language.
      const shared = current.filter(({ value }) => other.some((p) => p.value.url === value.url));
      const exclusive = (options) => options.filter(({ value }) => !shared.some((p) => p.value.url === value.url));
      return {
        shared,
        [this.language]: exclusive(current),
        [this.language === 'es' ? 'en' : 'es']: exclusive(other),
      };
    },
  },
  methods: {
    ...mapActions('store', ['switchTracker']),
    p(key, args) {
      return nl2(this.$t(key, args), 'p');
    },
  },
};
</script>

<style lang="scss">
@media (max-width: 350px) {
  .about-dialog .q-dialog__inner {
    padding-inline: 8px;
  }
}

.about {
  overflow-wrap: anywhere;
  color: $primary;

  h1, h2, h3 {
    line-height: 1.25;
    letter-spacing: normal;
  }
  h2 {
    margin: 0 0 12px;
    font-size: 1.35rem;
  }
  p, .about-start {
    text-align: start;
    margin-bottom: 12px;
    line-height: 1.5;
    color: #4a4359;
  }
  .about-header, .about-body {
    padding: 24px clamp(16px, 3vw, 36px);
  }
  .about-header {
    background: linear-gradient(115deg, $primary, $secondary);
    padding-block: 16px;
    gap: 20px;
    h1 {
      font-size: 2rem;
      color: white;
    }
    p, a {
      color: #f5eafa;
      margin: 0;
    }
    a {
      text-decoration: underline;
    }
  }
  .section + .section {
    margin-top: 24px;
  }
  .about-actions {
    position: sticky;
    bottom: 0;
    border-top: 1px solid rgba($primary, 0.12);
  }
  .about-trackers {
    width: min(100%, 540px);
    .q-btn {
      flex: 1 1 0;
      min-width: max-content;
      padding: 12px 20px;
    }
    .q-btn__content {
      align-items: center;
      justify-content: center;
      gap: 8px;
      white-space: nowrap;
    }
    .q-icon {
      font-size: 26px;
      margin: 0;
      img { border-radius: 4px; }
    }
    @media (max-width: 560px) {
      .q-btn { padding-inline: 10px; }
      .q-btn__content {
        flex-direction: column;
        span { font-size: 0.875rem; }
      }
    }
  }
  .about-start {
    .q-form {
      display: inline-block;
      vertical-align: middle;
      width: 148px;
      max-width: 100%;
      margin: 2px 3px;
    }
    .user-search {
      max-width: none;
      min-width: 0;
      background: rgba($primary, 0.94);
      border-radius: 4px;
      .q-field__control {
        padding-left: 9px;
      }
      .q-field__control,
      .q-field__marginal,
      .q-field__native,
      .q-btn {
        height: 34px;
        min-height: 34px;
      }
      .q-field__native, .prefix {
        font-size: 0.9rem;
      }
      .q-btn {
        padding: 0;
        width: 34px;
        .q-icon {
          font-size: 20px;
        }
      }
    }
  }
  .about-lists {
    gap: 8px 20px;
    color: $secondary;
    font-weight: 500;
    .q-icon {
      margin-right: 4px;
    }
  }
  .feature-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
    gap: 12px;
  }
  .feature {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 16px;
    background: #f6f3fa;
    border-radius: 12px;
    h3 {
      margin: 0 0 5px;
      font-size: 1rem;
      font-weight: 600;
    }
    p {
      font-size: 0.925rem;
    }
  }
  @media (max-width: $breakpoint-xs-max) {
    .about-header {
      gap: 12px;
      h1 {
        font-size: clamp(1.5rem, 8vw, 2rem);
      }
      .q-img {
        max-width: min(66px, 20vw);
      }
    }
    .feature {
      padding: 12px;
      gap: 12px;
    }
  }

  a {
    color: $accent;
    text-decoration: none;

    &:hover,
    &:active {
      text-decoration: underline;
    }
  }

  ul {
    margin-top: 0;

    a {
      color: $secondary;

      &:hover,
      &:active {
        color: $accent;
        text-decoration: none;
      }
    }
  }

  .provider-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 160px), 1fr));
    gap: 8px 16px;
    padding: 0;
    list-style: none;

    a {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 32px;
    }

    img {
      border-radius: 4px;
      object-fit: contain;
    }
  }

  .section {
    p:last-child {
      margin-bottom: 0;
    }
  }
}
</style>
