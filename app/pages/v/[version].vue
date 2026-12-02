<script setup lang="ts">
// PLP /v/{version}: the gallery filtered on a game version (US-20, Q107).
import GalleryPage from '~/features/gallery/GalleryPage.vue'

// A new instance per version: the version read once by the page must follow a client navigation between versions
definePageMeta({ key: (route) => route.path })
const route = useRoute()
</script>

<template>
  <GalleryPage :slug="String(route.params.version)" />
</template>
