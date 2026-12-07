<script setup lang="ts">
// Collection page (/collections/[id], US-34, v1.x, T-61): gated by features.collections.
import CollectionView from '~/features/social/CollectionView.vue'

const route = useRoute()
const settings = usePublicSettings()
if (!settings.value?.features.collections) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
const id = String(route.params.id)
</script>

<template>
  <CollectionView :collection-id="id" />
</template>
