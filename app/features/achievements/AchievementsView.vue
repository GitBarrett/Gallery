<script setup lang="ts">
// Achievements ("Hauts faits") catalogue & progress view.
import type { AchievementCategory } from '~~/shared/contracts/achievements'
import { api } from '~/services/api'

const { t } = useI18n()
const { data } = await useAsyncData('achievements', () => api.achievements(useRequestFetch()))

const CATEGORIES: readonly ('all' | AchievementCategory)[] = [
  'all',
  'exploration',
  'rarity',
  'social',
  'contests',
  'feats',
]
const selected = ref<'all' | AchievementCategory>('all')

const filtered = computed(() => {
  const items = data.value?.items ?? []
  return selected.value === 'all' ? items : items.filter((item) => item.category === selected.value)
})
</script>

<template>
  <section v-if="data" class="achievements" aria-labelledby="achievements-title">
    <header class="header">
      <div>
        <h1 id="achievements-title" class="title">{{ t('achievements.title') }}</h1>
        <p class="subtitle">
          {{ t('achievements.summary', { unlocked: data.unlockedCount, total: data.totalCount }) }}
        </p>
      </div>
      <div class="points-badge">
        <span class="points-value">{{ data.totalPoints }}</span>
        <span class="points-label">{{ t('achievements.points') }}</span>
      </div>
    </header>

    <div class="filters" role="tablist" :aria-label="t('achievements.categoriesLabel')">
      <button
        v-for="cat in CATEGORIES"
        :key="cat"
        type="button"
        role="tab"
        :aria-selected="selected === cat"
        :class="['tab', { active: selected === cat }]"
        @click="selected = cat"
      >
        {{ t(`achievements.categories.${cat}`) }}
      </button>
    </div>

    <ul class="grid">
      <li v-for="item in filtered" :key="item.key" :class="['card', { unlocked: item.unlocked }]">
        <div class="card-top">
          <strong class="card-title">{{ t(`achievements.items.${item.key}.title`) }}</strong>
          <span class="card-points">{{ item.points }} {{ t('achievements.pts') }}</span>
        </div>
        <p class="card-desc">{{ t(`achievements.items.${item.key}.desc`) }}</p>
        <div class="card-foot">
          <span class="cat-tag">{{ t(`achievements.categories.${item.category}`) }}</span>
          <span v-if="item.unlocked" class="state unlocked-text">{{ t('achievements.unlocked') }}</span>
          <span v-else class="state">{{ item.progress }} / {{ item.target }}</span>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.achievements {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.header {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: center;
  justify-content: space-between;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.subtitle {
  margin: var(--space-1) 0 0;
  color: var(--color-text-muted);
}

.points-badge {
  display: flex;
  gap: var(--space-2);
  align-items: baseline;
  padding: var(--space-2) var(--space-4);
  border: var(--border-width) solid var(--color-gold);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.points-value {
  color: var(--color-gold);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: var(--weight-semibold);
}

.points-label {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.tab {
  padding: var(--space-1-5) var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-muted);
  font: inherit;
  font-size: var(--text-sm);
  cursor: pointer;
}

.tab.active {
  border-color: var(--color-gold);
  color: var(--color-gold);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  opacity: 0.7;
}

.card.unlocked {
  border-color: var(--color-gold);
  opacity: 1;
}

.card-top {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: space-between;
}

.card-title {
  font-family: var(--font-display);
}

.card-points {
  color: var(--color-gold);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  white-space: nowrap;
}

.card-desc {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  font-size: var(--text-xs);
}

.cat-tag {
  color: var(--color-text-muted);
}

.state {
  color: var(--color-text-muted);
}

.unlocked-text {
  color: var(--color-gold);
  font-weight: var(--weight-semibold);
}
</style>
