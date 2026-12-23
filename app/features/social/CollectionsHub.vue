<script setup lang="ts">
// Collections hub (/collections, US-34, v1.x, T-61): member's collections + quick create, or sign-in prompt for visitors.
import type { CollectionSummary } from '~~/shared/contracts/social'
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const localePath = useLocalePath()
const fetch = useRequestFetch()
const { me } = await useMe()

const items = ref<CollectionSummary[]>([])
const name = ref('')
const description = ref('')
const isPublic = ref(true)
const busy = ref(false)
const error = ref<string>()

const { data } = me.value
  ? await useAsyncData('my-collections', () => api.myCollections(fetch).catch(() => ({ items: [] })))
  : { data: ref<{ items: CollectionSummary[] }>({ items: [] }) }

watchEffect(() => {
  if (data.value?.items) items.value = [...data.value.items]
})

const signinTo = computed(() => `${localePath('/signin')}?redirect=${encodeURIComponent(localePath('/collections'))}`)

async function create() {
  const trimmed = name.value.trim()
  if (!trimmed || busy.value) return
  busy.value = true
  error.value = undefined
  try {
    const created = await api.createCollection({
      name: trimmed,
      description: description.value.trim() || undefined,
      isPublic: isPublic.value,
    })
    items.value.unshift(created)
    name.value = ''
    description.value = ''
    isPublic.value = true
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="collections" aria-labelledby="collections-title">
    <h1 id="collections-title" class="title">{{ t('collections.title') }}</h1>

    <UiEmptyState v-if="!me" :title="t('collections.empty')">
      <template #action>
        <UiButton :to="signinTo">{{ t('layout.signIn') }}</UiButton>
      </template>
    </UiEmptyState>

    <template v-else>
      <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

      <form class="create-form" @submit.prevent="create">
        <h2 class="section-title">{{ t('collections.createTitle') }}</h2>
        <div class="fields">
          <UiInput
            v-model="name"
            :label="t('collections.nameLabel')"
            :placeholder="t('collections.namePlaceholder')"
            required
          />
          <UiInput v-model="description" :label="t('collections.descriptionLabel')" />
        </div>
        <label class="toggle">
          <input v-model="isPublic" type="checkbox" />
          <span>{{ t('collections.publicLabel') }}</span>
        </label>
        <UiButton type="submit" :disabled="busy || !name.trim()">{{ t('collections.createTitle') }}</UiButton>
      </form>

      <ul v-if="items.length" class="grid">
        <li v-for="col in items" :key="col.id" class="card">
          <NuxtLink :to="localePath(`/collections/${col.id}`)" class="card-link">
            <strong class="card-name">{{ col.name }}</strong>
            <span class="card-meta">
              {{ t('collections.count', { count: col.photoCount }, col.photoCount) }} ·
              {{ col.isPublic ? t('collections.publicBadge') : t('collections.privateBadge') }}
            </span>
          </NuxtLink>
        </li>
      </ul>
      <UiEmptyState v-else :title="t('collections.empty')" :heading-level="2" />
    </template>
  </section>
</template>

<style scoped>
.collections {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-lg);
}

.create-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  align-items: flex-start;
  width: 100%;
  max-width: 36rem;
  margin: 0 auto;
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
}

.toggle {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  min-height: var(--control-md);
  cursor: pointer;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.card {
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.card-link {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-4);
  color: inherit;
  text-decoration: none;
}

.card-name {
  color: var(--color-gold);
  font-family: var(--font-display);
}

.card-link:hover .card-name {
  text-decoration: underline;
}

.card-meta {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
