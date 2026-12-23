<template>
  <a
    draggable="false"
    :href="href"
    target="_blank"
    rel="noopener"
    :aria-label="aria"
    class="non-selectable"
    @click.exact="openOnce"
    @mousedown.prevent
  >
    <slot />
  </a>
</template>

<script>
export default {
  props: {
    href: {
      type: String,
      default: '#',
    },
    open: {
      type: Function,
      default: undefined,
    },
    aria: {
      type: String,
      default: undefined,
    },
  },
  data() {
    return {
      isOpening: false,
    };
  },
  methods: {
    async openOnce(event) {
      if (!this.open) return;
      event.preventDefault();
      if (!this.isOpening) {
        this.isOpening = true;
        await this.open();
        this.isOpening = false;
      }
    },
  },
};
</script>
