<script setup lang="ts">
// Contests hub (/contests, US-47, v1.x, T-64a/d): gated by features.contests.
import ContestsHub from '~/features/contests/ContestsHub.vue'

const { t } = useI18n()
useHead({ title: () => t('contests.title') })
const settings = usePublicSettings()
if (!settings.value?.features.contests) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
</script>

<template>
  <ContestsHub />
</template>
