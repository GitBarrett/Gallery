<script setup lang="ts">
// Quest banner of the home (US-24.3, Main mockup): an open contest, announced with a call to take part. Shown only with
// `features.contests` and a contest given; the contests come with T-64, so the home gives none until then.
defineProps<{ enabled: boolean; contest: { title: string; text: string; slug: string; hasEntry?: boolean } | null }>()
const { t } = useI18n()
const localePath = useLocalePath()
</script>

<template>
  <aside v-if="enabled && contest" class="quest" :aria-label="t('home.quest.label')">
    <div class="body">
      <!-- The quest mark of the Main mockup: a gold « ! » (decorative, the text says « New contest ») -->
      <svg class="mark" width="20" height="28" viewBox="-2 -1 24 30" aria-hidden="true">
        <path d="M6.3 3.4C6.1 1.6 7.6 1 10 1s3.9 0.6 3.7 2.4L12.1 17c-0.2 1.3-0.9 1.7-2.1 1.7s-1.9-0.4-2.1-1.7Z" />
        <circle cx="10" cy="23.4" r="3.1" />
      </svg>
      <p class="text">
        <strong>{{ t('home.quest.new', { title: contest.title }) }}</strong>
        {{ contest.text }}
      </p>
    </div>
    <UiButton :to="localePath(`/contests/${contest.slug}`)" variant="secondary">
      {{ contest.hasEntry ? t('home.quest.viewEntries') : t('home.quest.accept') }}
    </UiButton>
  </aside>
</template>

<style scoped>
.quest {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3) var(--space-4);
  border: var(--border-width) solid var(--color-accent);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.body {
  display: flex;
  flex: 1 1 300px;
  gap: var(--space-3);
  align-items: flex-start;
}

.mark {
  flex: none;
  margin-top: var(--space-0-5);
  fill: var(--color-accent);
  filter: drop-shadow(0 0 2px var(--color-accent));
}

.text {
  margin: 0;
}
</style>
