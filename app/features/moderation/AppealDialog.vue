<script setup lang="ts">
// In-app appeal form (US-52.5, v1.x, T-71): 20..2000 characters, one appeal per decision.
import { api, errorMessageKey } from '~/services/api'

const props = defineProps<{ decisionId: string }>()
const { t } = useI18n()
const message = ref('')
const busy = ref(false)
const sent = ref(false)
const error = ref<string>()

const valid = computed(() => {
  const len = message.value.trim().length
  return len >= 20 && len <= 2000
})

async function submit() {
  if (!valid.value || busy.value) return
  busy.value = true
  error.value = undefined
  try {
    await api.submitAppeal({ decisionId: props.decisionId, message: message.value.trim() })
    sent.value = true
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="appeal-form" @submit.prevent="submit">
    <h2 class="title">{{ t('appeals.title') }}</h2>
    <p class="hint">{{ t('appeals.hint') }}</p>
    <textarea v-model="message" minlength="20" maxlength="2000" required class="textarea"></textarea>
    <p v-if="sent" class="status" role="status">{{ t('appeals.sent') }}</p>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <UiButton type="submit" :disabled="!valid || busy || sent">{{ t('appeals.submit') }}</UiButton>
  </form>
</template>

<style scoped>
.appeal-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  align-items: flex-start;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.textarea {
  width: 100%;
  min-height: 120px;
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-text);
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
