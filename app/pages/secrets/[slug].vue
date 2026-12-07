<script setup lang="ts">
// Hidden noindex secret quest page (US-81, v1.x, T-73).
import SecretTerminal from '~/features/surprises/SecretTerminal.vue'

const route = useRoute()
const flags = useFeatureFlags()
const slug = computed(() => String(route.params.slug ?? 'the-lost-shot'))
useSeoMeta({ robots: 'noindex, nofollow' })
</script>

<template>
  <section class="secret-page">
    <SecretTerminal v-if="flags.secrets" open :slug="slug" @close="navigateTo('/')" />
  </section>
</template>
