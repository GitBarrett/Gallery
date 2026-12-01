<script setup lang="ts">
// Admin audit log (/admin/audit, US-58.2): filterable by action.
import { api } from '~/services/api'

const { t } = useI18n()
const action = ref('')
// The visitor's cookies on the server-side call: without them, a preview answers with Cloudflare Access
const fetch = useRequestFetch()
const { data, refresh } = await useAsyncData('admin-audit', () =>
  api.adminAudit(action.value.trim() ? { action: action.value.trim() } : {}, fetch),
)
</script>

<template>
  <section class="audit" aria-labelledby="audit-title">
    <h1 id="audit-title" class="title">{{ t('adminAudit.title') }}</h1>
    <form class="filters" @submit.prevent="refresh()">
      <UiInput v-model="action" :label="t('adminAudit.actionFilter')" maxlength="80" />
      <UiButton type="submit" variant="secondary">{{ t('adminAudit.filter') }}</UiButton>
    </form>
    <p v-if="!(data?.entries.length ?? 0)" class="empty">{{ t('adminAudit.empty') }}</p>
    <ul v-else class="list">
      <li v-for="entry in data?.entries ?? []" :key="entry.id" class="row">
        <strong>{{ entry.action }}</strong>
        <span class="meta">{{ entry.targetType }}:{{ entry.targetId }} · {{ entry.createdAt }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.audit,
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

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: flex-end;
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  justify-content: space-between;
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.meta,
.empty {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
</style>
