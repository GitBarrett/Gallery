<script setup lang="ts">
// Dedicated bug report page (/feedback, US-79.2, US-60). Also resolves Vue Router matching for /feedback.
import BugReportForm from '~/features/feedback/BugReportForm.vue'

const { t } = useI18n()
usePageHead({
  title: () => t('feedback.title'),
  description: () => t('feedback.pageDescription'),
  path: () => '/feedback',
})
</script>

<template>
  <section class="page" aria-labelledby="feedback-page-title">
    <h1 id="feedback-page-title" class="title">{{ t('feedback.title') }}</h1>
    <BugReportForm />
  </section>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: var(--dialog-width);
  margin: 0 auto;
  padding: var(--space-4) 0;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}
</style>
