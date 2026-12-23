<template>
  <item-button
    icon="date_range"
    :to="{ name: 'calendar', query }"
    active-class="bg-secondary text-white"
    :aria-label="$t('animeCalendar')"
    :label="icon ? '' : $t('animeCalendar')"
    :caption="icon ? $t('animeCalendar') : $t('animeCalendarDescription')"
  />
</template>

<script>
export default {
  props: {
    query: Object,
    icon: {
      type: Boolean,
      default: false,
    },
  },
};
</script>
