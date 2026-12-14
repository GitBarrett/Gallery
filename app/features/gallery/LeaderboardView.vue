<script setup lang="ts">
// Leaderboard (US-22, US-70.3, v1.x, T-63): podium + ranks 4-10, expandable 11-50, "Your best", low-count gauge.
import { LEADERBOARD_PERIODS, type LeaderboardPeriod } from '~~/shared/contracts/leaderboard'
import { api } from '~/services/api'
import { useGameVersions } from './useGameVersions'

const { t } = useI18n()
const localePath = useLocalePath()
const fetch = useRequestFetch()

const selectedPeriod = ref<LeaderboardPeriod>()
const selectedVersion = ref<string>('all')
const showRest = ref(false)

const [versions, { data, refresh }] = await Promise.all([
  useGameVersions(),
  useAsyncData('leaderboard', () =>
    api.leaderboard(
      {
        ...(selectedPeriod.value ? { period: selectedPeriod.value } : {}),
        ...(selectedVersion.value !== 'all' ? { version: selectedVersion.value } : {}),
      },
      fetch,
    ),
  ),
])

const activePeriod = computed(() => data.value?.effectivePeriod ?? selectedPeriod.value ?? 'week')
const podium = computed(() => (data.value?.items ?? []).slice(0, 3))
const topTen = computed(() => (data.value?.items ?? []).slice(3, 10))
const rest = computed(() => (data.value?.items ?? []).slice(10, 50))
const visibleRest = computed(() => (showRest.value ? rest.value : []))

async function choosePeriod(period: LeaderboardPeriod) {
  selectedPeriod.value = period
  showRest.value = false
  await refresh()
}

async function chooseVersion() {
  showRest.value = false
  await refresh()
}
</script>

<template>
  <section class="leaderboard" aria-labelledby="leaderboard-title">
    <header class="header">
      <h1 id="leaderboard-title" class="title">{{ t('leaderboard.title') }}</h1>
      <p class="subtitle">{{ t('leaderboard.description') }}</p>
    </header>

    <div class="controls">
      <div role="tablist" :aria-label="t('leaderboard.periodLabel')" class="periods">
        <button
          v-for="period in LEADERBOARD_PERIODS"
          :key="period"
          type="button"
          role="tab"
          :aria-selected="activePeriod === period"
          class="period-tab"
          :class="{ active: activePeriod === period }"
          @click="choosePeriod(period)"
        >
          {{ t(`leaderboard.periods.${period}`) }}
        </button>
      </div>
      <label class="version-filter">
        <span class="visually-hidden">{{ t('leaderboard.versionLabel') }}</span>
        <select v-model="selectedVersion" class="select" @change="chooseVersion">
          <option value="all">{{ t('leaderboard.allVersions') }}</option>
          <option v-for="v in versions" :key="v.slug" :value="v.slug">{{ v.nameEn }}</option>
        </select>
      </label>
    </div>

    <aside v-if="data?.yourBest" class="your-best" aria-label="Your best">
      <NuxtLink :to="localePath(`/p/${data.yourBest.photoId}`)" class="best-link">
        {{ t('leaderboard.yourBest', { rank: data.yourBest.rank, title: data.yourBest.title }) }}
      </NuxtLink>
      <span v-if="data.yourBest.nextMilestone" class="best-gap">
        {{
          t(
            'leaderboard.nextMilestone',
            {
              count: data.yourBest.nextMilestone.positionsAway,
              target: data.yourBest.nextMilestone.targetRank,
            },
            data.yourBest.nextMilestone.positionsAway,
          )
        }}
      </span>
      <span v-else class="best-gap">{{ t('leaderboard.topTen') }}</span>
    </aside>

    <div v-if="data && data.totalInPeriod < 10" class="low-count">
      <p class="low-text">{{ t('leaderboard.lowCount', { count: data.totalInPeriod }) }}</p>
      <progress :value="data.totalInPeriod" max="10" class="gauge"></progress>
      <UiButton :to="localePath('/upload')">{{ t('leaderboard.uploadCta') }}</UiButton>
    </div>

    <template v-if="podium.length">
      <ol class="podium">
        <li v-for="entry in podium" :key="entry.id" class="podium-card" :class="[entry.quality, `place-${entry.rank}`]">
          <NuxtLink :to="localePath(`/p/${entry.id}`)" class="card-link">
            <span class="rank">#{{ entry.rank }}</span>
            <UiWowImage
              :photo-id="entry.id"
              :alt="entry.title"
              :width="entry.width"
              :height="entry.height"
              class="thumb"
            />
            <span class="card-title">{{ entry.title }}</span>
            <span class="card-meta">{{ entry.author.username }} · {{ entry.likes }}</span>
          </NuxtLink>
        </li>
      </ol>

      <ol v-if="topTen.length || visibleRest.length" class="rows" start="4">
        <li v-for="entry in [...topTen, ...visibleRest]" :key="entry.id" class="row">
          <NuxtLink :to="localePath(`/p/${entry.id}`)" class="row-link">
            <span class="row-rank">{{ entry.rank }}</span>
            <UiWowImage
              :photo-id="entry.id"
              :alt="entry.title"
              :width="entry.width"
              :height="entry.height"
              class="row-thumb"
            />
            <span class="row-text">
              <span class="row-title" :class="entry.quality">{{ entry.title }}</span>
              <span class="row-author">{{ entry.author.username }}</span>
            </span>
            <span class="row-likes">♥ {{ entry.likes }}</span>
          </NuxtLink>
        </li>
      </ol>

      <div class="footer-actions">
        <UiButton v-if="rest.length && !showRest" variant="secondary" @click="showRest = true">
          {{ t('leaderboard.showMore') }}
        </UiButton>
        <UiButton
          v-if="data && data.totalInPeriod > 50"
          :to="localePath({ path: '/explore', query: { sort: 'likes' } })"
          variant="secondary"
        >
          {{ t('leaderboard.browseAll', { count: data.totalInPeriod }) }}
        </UiButton>
      </div>
    </template>

    <UiEmptyState v-else :title="t('leaderboard.empty')" />
  </section>
</template>

<style scoped>
.leaderboard {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.header {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.subtitle {
  margin: 0;
  color: var(--color-text-muted);
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
  justify-content: space-between;
}

.periods {
  display: flex;
  gap: var(--space-2);
}

.period-tab {
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
}

.period-tab.active {
  border-color: var(--color-gold);
  color: var(--color-text);
}

.select {
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.your-best,
.low-count {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.best-link {
  color: var(--color-gold);
  font-weight: 600;
  text-decoration: none;
}

.best-gap,
.low-text {
  margin: 0;
  color: var(--color-text-muted);
}

.gauge {
  flex: 1 1 160px;
  height: 10px;
}

.podium {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Mockup order: second, first (centre, largest), third */
.podium-card {
  flex: 1 1 220px;
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  overflow: hidden;
}

.place-1 {
  order: 2;
  flex-grow: 1.4;
  border-color: var(--color-accent);
}

.place-2 {
  order: 1;
}

.place-3 {
  order: 3;
}

.card-link {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  color: inherit;
  text-decoration: none;
}

.rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-start;
  min-width: var(--control-md);
  min-height: var(--control-md);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: var(--text-lg);
}

.place-1 .rank {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.thumb {
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: var(--radius-sm);
}

.card-title {
  font-weight: 600;
}

.card-meta {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.rows {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.row-thumb {
  width: 80px;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: var(--radius-sm);
}

.row-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.row-link {
  display: grid;
  grid-template-columns: 40px 80px 1fr auto;
  gap: var(--space-3);
  align-items: center;
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: inherit;
  text-decoration: none;
}

.row-rank {
  color: var(--color-gold);
  font-weight: 600;
}

.row-author,
.row-likes {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.footer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
</style>
