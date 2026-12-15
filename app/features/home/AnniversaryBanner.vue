<script setup lang="ts">
// Birthday banner of the home on 23 November (US-80.6): a quest banner with the gold « ! » mark, decorative like the
// one of QuestBanner. Shown by the page only when seasonalAccessory() says so.
const { t } = useI18n()
</script>

<template>
  <aside class="banner" :aria-label="t('eggs.birthday')">
    <svg class="mark" width="20" height="28" viewBox="-2 -1 24 30" aria-hidden="true">
      <path d="M6.3 3.4C6.1 1.6 7.6 1 10 1s3.9 0.6 3.7 2.4L12.1 17c-0.2 1.3-0.9 1.7-2.1 1.7s-1.9-0.4-2.1-1.7Z" />
      <circle cx="10" cy="23.4" r="3.1" />
    </svg>
    <p class="text">{{ t('eggs.birthday') }}</p>
  </aside>
</template>

<style scoped>
.banner {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border: var(--border-width) solid var(--color-accent);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.mark {
  flex: none;
  fill: var(--color-accent);
  filter: drop-shadow(0 0 2px var(--color-accent));
}

.text {
  margin: 0;
}
</style>
