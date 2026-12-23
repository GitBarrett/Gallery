<script setup lang="ts">
// Collections hub (/collections, US-34, v1.x, T-61).
import CollectionsHub from '~/features/social/CollectionsHub.vue'

const { t } = useI18n()
const flags = useFeatureFlags()
if (!flags.value.collections) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
useHead({ title: () => t('collections.title') })
</script>

<template>
  <CollectionsHub />
</template>
