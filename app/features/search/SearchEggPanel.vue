<script setup lang="ts">
// Answer of a search easter egg (US-80.3): the search is not run. Shown in place of the results.
import { api } from '~/services/api'
import type { SearchEasterEgg } from '~/features/surprises/konami'
import { useEggState } from '~/features/surprises/useEggs'

const props = defineProps<{ egg: Exclude<SearchEasterEgg, null>; query: string }>()
const { t } = useI18n()
const localePath = useLocalePath()
const { dancing, afk } = useEggState()
const busy = ref(false)

onMounted(() => {
  if (props.egg === 'dance') {
    dancing.value = true
    setTimeout(() => (dancing.value = false), 5_000)
  }
  if (props.egg === 'afk') afk.value = true
})

// shortcut: the capture is drawn from the first page of the latest captures, not from the whole gallery
async function leeroy() {
  if (busy.value) return
  busy.value = true
  try {
    const { items } = await api.photos({ sort: 'recent' })
    const pick = items[Math.floor(Math.random() * items.length)]
    if (pick) await navigateTo(localePath(`/p/${pick.id}`))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="egg">
    <UiEmptyState v-if="egg === 'mrgl'" :title="t('search.noResult', { query })" :description="t('eggs.mrgl')" />
    <UiButton v-else-if="egg === 'leeroy'" :disabled="busy" @click="leeroy">{{ t('eggs.leeroy') }}</UiButton>
    <p v-else class="hint">{{ t('search.hint') }}</p>
  </div>
</template>
