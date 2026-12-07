<script setup lang="ts">
// Ad slot (US-73.1–US-73.6, v1.x, T-67): gated by features.ads, non-personalized without consent, CLS-safe.
const props = withDefaults(
  defineProps<{
    placement: 'grid' | 'footer' | 'sidebar'
    filled?: boolean
  }>(),
  { filled: true },
)

const { t } = useI18n()
const flags = useFeatureFlags()
const { consent } = useConsent()
const personalized = computed(() => consent.value?.analytics === true)
</script>

<template>
  <aside
    v-if="flags.ads && props.filled"
    class="ad-slot"
    :class="`ad-${placement}`"
    :data-npa="personalized ? '0' : '1'"
    :aria-label="t('ads.label')"
  >
    <p class="ad-label">{{ t('ads.label') }}</p>
    <div class="ad-frame">
      <slot />
    </div>
  </aside>
</template>

<style scoped>
.ad-slot {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  align-items: center;
  width: 100%;
  padding: var(--space-2);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
}

.ad-label {
  margin: 0;
  color: var(--color-text-faint);
  font-size: var(--text-xs);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.ad-frame {
  width: 100%;
  min-height: 90px;
}

.ad-grid .ad-frame,
.ad-sidebar .ad-frame {
  min-height: 250px;
}
</style>
