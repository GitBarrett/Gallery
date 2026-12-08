<script setup lang="ts">
// Member donation history in /settings (US-78.1, US-78.2, v1.1, T-69): hidden when 0 donations.
import { api } from '~/services/api'

const { t, locale } = useI18n()
const { data } = await useAsyncData('my-donations', () =>
  api.myDonations(useRequestFetch()).catch(() => ({ items: [] })),
)
const items = computed(() => data.value?.items ?? [])
</script>

<template>
  <section v-if="items.length" class="history" aria-labelledby="donations-history-title">
    <h2 id="donations-history-title" class="section-title">{{ t('donations.historyTitle') }}</h2>
    <ul class="list">
      <li v-for="d in items" :key="d.id" class="row">
        <span>{{ new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(d.createdAt)) }}</span>
        <strong>{{ (d.amountCents / 100).toFixed(2) }} {{ d.currency }}</strong>
        <span class="status">{{ d.status }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.history {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-lg);
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  justify-content: space-between;
}

.status {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
</style>
