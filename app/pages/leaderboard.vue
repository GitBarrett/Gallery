<script setup lang="ts">
// Leaderboard (/leaderboard, US-22, US-70.3, v1.x, T-63): gated by features.leaderboard.
import LeaderboardView from '~/features/gallery/LeaderboardView.vue'

const { t } = useI18n()
useHead({ title: () => t('leaderboard.title') })
const settings = usePublicSettings()
if (!settings.value?.features.leaderboard) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
</script>

<template>
  <LeaderboardView />
</template>
