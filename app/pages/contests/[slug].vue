<script setup lang="ts">
// Contest page (/contests/[slug], US-41, US-46.2, v1.x, T-64b).
import ContestView from '~/features/contests/ContestView.vue'

const route = useRoute()
const settings = usePublicSettings()
if (!settings.value?.features.contests) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
const slug = String(route.params.slug)
</script>

<template>
  <ContestView :slug="slug" />
</template>
