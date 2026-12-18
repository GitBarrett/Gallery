<script setup lang="ts">
// « Captures earn their rarity » of the home (Main mockup, T-57ah): the five tiers and the likes each needs, read in
// the public settings (the admin's thresholds, US-71.5), linked to the help. Before the settings are known, the tiers
// alone (07 § Aucun bloc vide: never an empty rule).
import { QUALITIES, type Quality } from '~~/shared/domain/quality'

defineProps<{ counts?: Partial<Record<Quality, number>> }>()
const { t, n } = useI18n()
const localePath = useLocalePath()
const settings = usePublicSettings()
// Shapes of the mockup, so a tier is never told by its colour alone (US-75.5)
const MARKS: Record<Quality, string> = { poor: '○', uncommon: '●', rare: '■', epic: '★', legendary: '◆' }
const rule = (quality: Quality) => {
  if (quality === 'poor') return t('home.rarity.start')
  const likes = settings.value?.qualityThresholds[quality]
  return likes === undefined ? '' : t('home.rarity.from', { count: n(likes) })
}
</script>

<template>
  <section class="rarity" aria-labelledby="rarity-title">
    <div class="intro">
      <h2 id="rarity-title" class="title">{{ t('home.rarity.title') }}</h2>
      <p class="lead">
        {{ t('home.rarity.lead') }}
        <NuxtLink :to="localePath('/help/quality')">{{ t('home.rarity.help') }}</NuxtLink>
      </p>
    </div>
    <ol class="tiers">
      <li v-for="quality in QUALITIES" :key="quality" class="tier" :class="quality">
        <!-- The gallery filtered by this tier; Poor is the default filter, so no query -->
        <NuxtLink class="link" :to="{ path: localePath('/explore'), query: quality === 'poor' ? {} : { quality } }">
          <span class="name" :style="{ '--tier': `var(--quality-${quality})` }">
            <span aria-hidden="true">{{ MARKS[quality] }}</span>{{ t(`quality.${quality}`) }}
          </span>
          <span v-if="rule(quality)" class="rule">{{ rule(quality) }}</span>
          <span v-if="counts?.[quality] !== undefined" class="count">
            {{ t('home.rarity.count', { count: n(counts[quality]!) }, counts[quality]!) }}
          </span>
        </NuxtLink>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.rarity {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  align-items: stretch;
  padding: var(--space-5) var(--space-6);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.intro {
  /* Full width: the title and the lead each on one line, the tiers below */
  max-width: none;
}

.title {
  margin: 0 0 var(--space-2);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.lead {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-md);
}

/* US-67.5: a 44 px touch target */
.lead a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
}

.tiers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: var(--space-2-5);
  margin: 0;
  padding: 0;
  list-style: none;
}

.tier {
  padding: var(--space-3) var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-bg);
}

.tier.legendary {
  border-color: var(--quality-legendary-border);
  box-shadow: var(--quality-legendary-glow);
}

/* US-67.5: the whole card is the 44 px touch target */
.link {
  display: block;
  min-height: var(--control-md);
  color: inherit;
  text-decoration: none;
}

.link:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
  border-radius: var(--radius-sm);
}

.name,
.rule,
.count {
  display: block;
  margin: 0;
}

.name {
  display: flex;
  gap: var(--space-1-5);
  align-items: center;
  margin-bottom: var(--space-1);
  color: var(--tier);
  font-size: var(--text-md);
  font-weight: var(--weight-semibold);
}

.rule {
  color: var(--color-text-muted);
  font-size: var(--text-xs);
}

.count {
  margin-top: var(--space-1);
  color: var(--color-text-soft);
  font-size: var(--text-xs);
  font-weight: var(--weight-semibold);
}
</style>
