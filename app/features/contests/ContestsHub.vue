<script setup lang="ts">
// Contests hub (US-47.1, US-47.2, v1.x, T-64d): current quest banner, upcoming, and archives with winner.
import { api } from '~/services/api'

const { t, locale } = useI18n()
const localePath = useLocalePath()
const { data } = await useAsyncData('contests-hub', () => api.contests(useRequestFetch()))
const items = computed(() => data.value?.items ?? [])
const current = computed(() => items.value.filter((c) => c.status === 'open' || c.status === 'judging'))
const upcoming = computed(() => items.value.filter((c) => c.status === 'scheduled'))
const archives = computed(() => items.value.filter((c) => c.status === 'closed' || c.status === 'cancelled'))
const titleOf = (c: { titleEn: string; titleFr: string }) => (locale.value === 'fr' ? c.titleFr : c.titleEn)
const descriptionOf = (c: { descriptionEn: string; descriptionFr: string }) =>
  locale.value === 'fr' ? c.descriptionFr : c.descriptionEn
</script>

<template>
  <section class="contests-hub" aria-labelledby="contests-title">
    <h1 id="contests-title" class="title">{{ t('contests.title') }}</h1>

    <template v-if="items.length">
      <section v-if="current.length" class="group" aria-labelledby="contests-current">
        <h2 id="contests-current" class="section-title">{{ t('contests.current') }}</h2>
        <ul class="list list-current">
          <li v-for="c in current" :key="c.id" class="card quest-banner">
            <NuxtLink :to="localePath(`/contests/${c.slug}`)" class="card-link">
              <strong>{{ titleOf(c) }}</strong>
              <span class="description">{{ descriptionOf(c) }}</span>
              <span class="meta">{{ c.theme }} · {{ c.status }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section v-if="upcoming.length" class="group" aria-labelledby="contests-upcoming">
        <h2 id="contests-upcoming" class="section-title">{{ t('contests.upcoming') }}</h2>
        <ul class="list">
          <li v-for="c in upcoming" :key="c.id" class="card">
            <NuxtLink :to="localePath(`/contests/${c.slug}`)" class="card-link">
              <strong>{{ titleOf(c) }}</strong>
              <span class="description">{{ descriptionOf(c) }}</span>
              <span class="meta">{{ c.theme }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section v-if="archives.length" class="group" aria-labelledby="contests-archives">
        <h2 id="contests-archives" class="section-title">{{ t('contests.archives') }}</h2>
        <ul class="list">
          <li v-for="c in archives" :key="c.id" class="card">
            <NuxtLink :to="localePath(`/contests/${c.slug}`)" class="card-link">
              <strong>{{ titleOf(c) }}</strong>
              <span class="description">{{ descriptionOf(c) }}</span>
              <span v-if="c.winner" class="winner">
                {{ t('contests.winnerOf', { title: c.winner.title, username: c.winner.username }) }}
              </span>
              <span v-else class="meta">{{ c.status === 'cancelled' ? t('contests.cancelledBadge') : c.theme }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </template>

    <UiEmptyState v-else :title="t('contests.emptyTitle')" :description="t('contests.emptyText')" />
  </section>
</template>

<style scoped>
.contests-hub,
.group {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.list-current {
  grid-template-columns: 1fr;
}

.card-link {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: inherit;
  text-decoration: none;
}

.quest-banner .card-link {
  border-color: var(--color-gold);
}

.winner {
  color: var(--color-gold);
  font-size: var(--text-sm);
}

.description {
  color: var(--color-text);
  font-size: var(--text-sm);
}

.meta {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
</style>
