<script setup lang="ts">
// Achievements ("Hauts faits") catalogue page.
import AchievementsView from '~/features/achievements/AchievementsView.vue'

const { t } = useI18n()
const flags = useFeatureFlags()
if (!flags.value.achievements) {
  throw createError({ statusCode: 404, statusMessage: 'Not found' })
}
useSeoMeta({ title: () => `${t('achievements.title')} — Legendary Shots` })
</script>

<template>
  <AchievementsView />
</template>
