<template>
  <span class="platform-icon flex flex-center" :style="{ backgroundColor: platform.color }" aria-hidden="true">
    <img v-if="platform.icon" draggable="false" :src="platform.icon" alt="" />
    <template v-else>{{ platform.name[0] }}</template>
  </span>
</template>

<script setup>
defineProps({ platform: { type: Object, required: true } });
</script>

<style lang="scss">
.platform-icon {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  background: rgba(white, 0.2);
  color: white;
  font-size: 0.8rem;
  font-weight: 600;
  img {
    width: 16px;
    height: 16px;
    object-fit: contain;
  }
}
</style>
