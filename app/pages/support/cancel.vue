<script setup lang="ts">
// Donation cancelled (/support/cancel, US-76.5, v1.1, T-68).
const { t } = useI18n()
const localePath = useLocalePath()
const settings = usePublicSettings()
if (!settings.value?.features.donations) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
</script>

<template>
  <section class="cancel">
    <h1>{{ t('donations.cancelTitle') }}</h1>
    <p>{{ t('donations.cancelText') }}</p>
    <UiButton :to="localePath('/support')" variant="secondary">{{ t('donations.backToSupport') }}</UiButton>
  </section>
</template>
