<script setup lang="ts">
// Admin bug reports (/admin/bug-reports, US-60.8, T-54b): list recent reports and mark spam.
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
// The visitor's cookies on the server-side call: without them, a preview answers with Cloudflare Access
const fetch = useRequestFetch()
const { data, refresh } = await useAsyncData('admin-bug-reports', () => api.adminBugReports(fetch))
const error = ref<string>()
const status = ref<string>()

async function markSpam(id: string) {
  error.value = undefined
  status.value = undefined
  try {
    await api.adminMarkBugReportSpam(id)
    status.value = t('adminBugReports.markedSpam')
    await refresh()
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
}
</script>

<template>
  <section class="reports" aria-labelledby="admin-bug-reports-title">
    <h1 id="admin-bug-reports-title" class="title">{{ t('adminBugReports.title') }}</h1>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <p v-if="status" class="status" role="status">{{ status }}</p>
    <p v-if="!(data?.items.length ?? 0)" class="empty">{{ t('adminBugReports.empty') }}</p>
    <ul v-else class="list">
      <li v-for="item in data?.items ?? []" :key="item.id" class="row">
        <div class="info">
          <strong>[{{ item.category }}] {{ item.status }}</strong>
          <span v-if="item.githubIssueNumber" class="meta">#{{ item.githubIssueNumber }}</span>
          <p class="body">{{ item.body.slice(0, 180) }}</p>
        </div>
        <UiButton v-if="item.status !== 'spam'" variant="secondary" @click="markSpam(item.id)">
          {{ t('adminBugReports.markSpam') }}
        </UiButton>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.reports,
.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-1);
}

.body {
  margin: 0;
}

.meta,
.empty {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.status {
  margin: 0;
  color: var(--color-text-soft);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
