<script setup lang="ts">
// GDPR data export request (US-06.1, US-06.2, v1.x, T-65).
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const busy = ref(false)
const sent = ref(false)
const error = ref<string>()

async function request() {
  if (busy.value) return
  busy.value = true
  sent.value = false
  error.value = undefined
  try {
    await api.requestDataExport()
    sent.value = true
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="export-card" aria-labelledby="export-title">
    <h2 id="export-title" class="section-title">{{ t('settings.export.title') }}</h2>
    <p class="hint">{{ t('settings.export.hint') }}</p>
    <UiButton variant="secondary" :disabled="busy" @click="request">{{ t('settings.export.button') }}</UiButton>
    <p v-if="sent" class="status" role="status">{{ t('settings.export.sent') }}</p>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
  </section>
</template>

<style scoped>
.export-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  align-items: flex-start;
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

.hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.status {
  margin: 0;
  color: var(--color-gold);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>
