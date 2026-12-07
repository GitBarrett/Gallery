<script setup lang="ts">
// Donation thank-you / pending status (/support/thank-you, US-76.4, v1.1, T-68).
import { useDonationStatus } from '~/features/donations/useDonationStatus'

const { t } = useI18n()
const route = useRoute()
const settings = usePublicSettings()
if (!settings.value?.features.donations) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
const refCode = String(route.query.ref ?? '')
const { data } = refCode ? await useDonationStatus(refCode) : { data: ref(null) }
</script>

<template>
  <section class="thank-you">
    <h1>{{ t('donations.thankYouTitle') }}</h1>
    <p>{{ data?.status === 'pending' ? t('donations.pendingText') : t('donations.thankYouText') }}</p>
  </section>
</template>
