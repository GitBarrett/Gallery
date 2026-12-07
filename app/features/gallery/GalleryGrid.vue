<script setup lang="ts">
// Grid of the PLP: the masonry of tiles, then infinite scroll (US-20.2): the next page loads when the end of the grid
// comes near; the « Load more » button does the same from the keyboard or without IntersectionObserver. After the
// last page: « You've seen everything ».
import AdSlot from '~/features/ads/AdSlot.vue'
import GalleryMasonry from './GalleryMasonry.vue'
import type { GridCapture } from './useGalleryFeed'

const props = defineProps<{
  captures: GridCapture[]
  label: string
  done: boolean
  loading: boolean
  error?: string
  /** One's own captures: the progress towards the next tier (07 § Qualité, point 6). */
  progress?: boolean
}>()
const emit = defineEmits<{ more: [] }>()
const { t } = useI18n()
const flags = useFeatureFlags()
const chunks = computed(() => {
  if (!flags.value.ads || props.captures.length <= 24) return [props.captures]
  const out: GridCapture[][] = []
  for (let i = 0; i < props.captures.length; i += 24) out.push(props.captures.slice(i, i + 24))
  return out
})

const end = ref<HTMLElement>()
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (!('IntersectionObserver' in window) || !end.value) return
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting) && !props.done && !props.loading) emit('more')
    },
    { rootMargin: '600px 0px' },
  )
  observer.observe(end.value)
})
// A page that leaves the end in view fires no new intersection: observing again reports it once more
watch(
  () => props.captures.length,
  () => {
    if (!observer || !end.value) return
    observer.unobserve(end.value)
    observer.observe(end.value)
  },
)
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div class="gallery">
    <template v-for="(chunk, idx) in chunks" :key="idx">
      <GalleryMasonry :captures="chunk" :label="label" :progress="progress" />
      <AdSlot v-if="flags.ads && idx < chunks.length - 1" placement="grid" />
    </template>
    <div ref="end" class="end">
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="done" class="done">{{ t('gallery.end') }}</p>
      <UiButton v-else variant="secondary" :disabled="loading" @click="emit('more')">
        {{ t('gallery.loadMore') }}
      </UiButton>
    </div>
  </div>
</template>

<style scoped>
.end {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  align-items: center;
  padding: var(--space-6) 0;
}

.done,
.error {
  margin: 0;
}

.done {
  color: var(--color-text-faint);
}

.error {
  color: var(--color-danger);
}
</style>
