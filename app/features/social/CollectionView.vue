<script setup lang="ts">
// Collection detail view (US-34.1, US-34.2, US-34.3, v1.x, T-61).
import type { GridCapture } from '~/features/gallery/useGalleryFeed'
import GalleryGrid from '~/features/gallery/GalleryGrid.vue'
import { api, errorMessageKey } from '~/services/api'

const props = defineProps<{ collectionId: string }>()
const { t } = useI18n()
const localePath = useLocalePath()
const fetch = useRequestFetch()
const { me } = await useMe()
const { data } = await useAsyncData(`collection:${props.collectionId}`, () =>
  api.collection(props.collectionId, undefined, fetch),
)
if (!data.value) throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })

const more = ref<GridCapture[]>([])
const next = ref(data.value.nextCursor)
const loading = ref(false)
const error = ref<string>()
const busy = ref(false)

const captures = computed(() => [...(data.value?.items ?? []), ...more.value])
const isOwner = computed(() =>
  Boolean(me.value && data.value && me.value.username.toLowerCase() === data.value.owner.username.toLowerCase()),
)

async function loadMore() {
  if (!next.value || loading.value) return
  loading.value = true
  error.value = undefined
  try {
    const page = await api.collection(props.collectionId, next.value)
    more.value.push(...page.items)
    next.value = page.nextCursor
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    loading.value = false
  }
}

async function removeCollection() {
  if (busy.value) return
  busy.value = true
  try {
    await api.deleteCollection(props.collectionId)
    await navigateTo(localePath(`/u/${me.value!.username}`))
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
    busy.value = false
  }
}
</script>

<template>
  <section v-if="data" class="collection-page" aria-labelledby="collection-title">
    <header class="header">
      <div class="title-row">
        <h1 id="collection-title" class="title">{{ data.name }}</h1>
        <span class="badge">{{ data.isPublic ? t('collections.publicBadge') : t('collections.privateBadge') }}</span>
      </div>
      <p class="meta">
        <NuxtLink :to="localePath(`/u/${data.owner.username}`)" class="owner">
          {{ t('collections.byAuthor', { username: data.owner.username }) }}
        </NuxtLink>
      </p>
      <p v-if="data.description" class="description">{{ data.description }}</p>
      <div v-if="isOwner" class="owner-actions">
        <UiButton variant="secondary" :disabled="busy" @click="removeCollection">{{
          t('collections.delete')
        }}</UiButton>
      </div>
    </header>

    <GalleryGrid
      v-if="captures.length"
      :captures="captures"
      :label="data.name"
      :done="!next"
      :loading="loading"
      :error="error && t(error)"
      @more="loadMore"
    />
    <UiEmptyState v-else :title="t('collections.emptyCaptures')" />
  </section>
</template>

<style scoped>
.collection-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.header {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.title-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.badge {
  padding: var(--space-1) var(--space-2);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  font-size: var(--text-xs);
}

.meta,
.description {
  margin: 0;
  color: var(--color-text-soft);
}

.owner {
  color: var(--color-gold);
  text-decoration: none;
}

.owner-actions {
  display: flex;
  gap: var(--space-2);
}
</style>
