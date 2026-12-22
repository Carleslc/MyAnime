<template>
  <item-button
    v-bind="$attrs"
    dense
    icon="delete"
    role="button"
    :disable="disable"
    :label="$t('resetSettings')"
    :caption="$t('resetSettingsDescription')"
    @click="confirming = true"
  />
  <q-dialog v-model="confirming" aria-labelledby="reset-title" aria-describedby="reset-description">
    <q-card style="width: 440px; max-width: 100%">
      <q-card-section>
        <h2 id="reset-title" class="text-h6 q-ma-none text-primary">{{ $t('resetSettingsTitle') }}</h2>
        <p id="reset-description" class="q-mt-sm q-mb-none text-left">{{ $t('resetSettingsMessage') }}</p>
      </q-card-section>
      <q-card-actions align="right" class="q-pa-md q-pt-none">
        <q-btn v-close-popup autofocus flat color="secondary" :label="$t('cancel')" />
        <q-btn
          v-close-popup
          unelevated
          color="negative"
          :disable="disable"
          :label="$t('resetSettingsConfirm')"
          @click="$emit('reset')"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script>
export default {
  inheritAttrs: false,
  props: { disable: Boolean },
  emits: ['reset'],
  data: () => ({ confirming: false }),
};
</script>
