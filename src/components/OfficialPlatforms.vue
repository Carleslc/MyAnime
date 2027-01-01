<template>
  <section class="official-platforms" aria-labelledby="platforms-title">
    <h2 id="platforms-title">{{ $t('catalogue.platforms') }}</h2>
    <div class="row">
      <q-btn
        v-for="platform in platforms"
        :key="platform.name"
        flat
        no-caps
        draggable="false"
        :href="platform.url"
        target="_blank"
        rel="noopener"
      >
        <span class="platform-icon flex flex-center" :style="{ backgroundColor: platform.color }" aria-hidden="true">
          <img v-if="platform.icon" draggable="false" :src="platform.icon" alt="" />
          <template v-else>{{ platform.name[0] }}</template>
        </span>
        <span>{{ platform.name }}</span>
      </q-btn>
    </div>
    <div class="text-caption muted">{{ $t('catalogue.platformsRegion') }}</div>
  </section>
</template>

<script setup>
defineProps({ platforms: { type: Array, required: true } });
</script>

<style lang="scss">
.official-platforms {
  .row {
    gap: 6px;
    margin: 8px 0 4px;
  }
  .q-btn {
    padding: 4px 10px 4px 8px;
    border-radius: 8px;
    background: rgba(white, 0.1);
  }
  .q-btn__content {
    gap: 8px;
  }
  .platform-icon {
    flex: none;
    width: 24px;
    height: 24px;
    border-radius: 5px;
    background: rgba(white, 0.2);
    font-size: 0.8rem;
    font-weight: 600;
  }
  img {
    width: 16px;
    height: 16px;
    object-fit: contain;
  }
}
</style>
