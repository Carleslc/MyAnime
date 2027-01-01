<template>
  <tooltip-button
    align-end
    type="a"
    href="https://ko-fi.com/carleslc"
    target="_blank"
    color="purple"
    label="<3"
    aria-label="Ko-fi"
    class="donation-button"
    icon="img:/kofi.png"
  >
    <template #tooltip>
      <div class="donation-message">
        <div v-for="line in paragraphs" :key="line">{{ line }}</div>
      </div>
    </template>
  </tooltip-button>
</template>

<script>
import TooltipButton from '@/components/TooltipButton.vue';

export default {
  components: { TooltipButton },
  computed: {
    paragraphs() {
      return this.$t('donate').trim().split(/\s*\n\s*/);
    },
  },
};
</script>

<style>
.donation-message {
  display: grid;
  gap: 1.5em;
  text-wrap: balance;
}

.donation-button .q-icon > img {
  width: 2rem;
  height: 2rem;
}
</style>
