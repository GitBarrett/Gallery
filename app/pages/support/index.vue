<script setup lang="ts">
// Support page (/support, US-76, v1.1, T-68): gated by features.donations.
import SupportForm from '~/features/donations/SupportForm.vue'

const { t } = useI18n()
useHead({ title: () => t('donations.title') })
const settings = usePublicSettings()
if (!settings.value?.features.donations) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
</script>

<template>
  <SupportForm />
</template>
