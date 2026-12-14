<script setup lang="ts">
// My collections (US-34, v1.x): the list behind the Collections link of the header. A visitor is asked to sign in.
import { api } from '~/services/api'

const { t } = useI18n()
const localePath = useLocalePath()
const fetch = useRequestFetch()
const { me } = await useMe()
const { data } = await useAsyncData('my-collections', () =>
  me.value ? api.myCollections(fetch).catch(() => null) : Promise.resolve(null),
)
</script>

<template>
  <section class="collections" aria-labelledby="collections-title">
    <h1 id="collections-title" class="title">{{ t('collections.title') }}</h1>
    <div v-if="!me" class="signin">
      <UiButton :to="localePath('/signin')">{{ t('collections.signinToSee') }}</UiButton>
    </div>
    <ul v-else-if="data?.items.length" class="list">
      <li v-for="c in data.items" :key="c.id">
        <NuxtLink :to="localePath(`/collections/${c.id}`)" class="item">
          <span class="name">{{ c.name }}</span>
          <span class="meta">
            {{ t('collections.count', { count: c.photoCount }, c.photoCount) }} ·
            {{ c.isPublic ? t('collections.publicBadge') : t('collections.privateBadge') }}
          </span>
        </NuxtLink>
      </li>
    </ul>
    <p v-else class="empty">{{ t('collections.empty') }}</p>
  </section>
</template>

<style scoped>
.collections {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: inherit;
  text-decoration: none;
}

.name {
  font-weight: 600;
}

.meta,
.empty {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
</style>
