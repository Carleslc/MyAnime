<template>
  <item-button
    icon="date_range"
    :to="{ name: 'calendar' }"
    active-class="bg-secondary text-white"
    :aria-label="$t('animeCalendar')"
    :label="icon ? '' : $t('animeCalendar')"
    :caption="$t('animeCalendarDescription')"
  />
</template>

<script>
export default {
  props: {
    icon: {
      type: Boolean,
      default: false,
    },
  },
};
</script>
