<script setup lang="ts">
// Reauthentication before a sensitive staff action (US-55.4, 08-securite.md § 3): TOTP or recovery code, valid 5 min.
// shortcut: code only, staff always have the TOTP; the password field comes with the member deletion (T-55a)
import { api, ApiError, errorMessageKey } from '~/services/api'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()

const code = ref('')
const sending = ref(false)
const error = ref<string>()

watch(open, (now) => {
  if (!now) return
  code.value = ''
  error.value = undefined
})

function messageOf(thrown: unknown): string {
  if (thrown instanceof ApiError && thrown.code === 'RATE_LIMITED') return 'auth.mfa.errors.rate_limited'
  if (thrown instanceof ApiError && thrown.details?.field === 'code') return 'auth.mfa.errors.wrong'
  return errorMessageKey(thrown)
}

async function submit() {
  error.value = undefined
  sending.value = true
  try {
    await api.reauth({ code: code.value.trim() })
    open.value = false
    emit('done')
  } catch (thrown) {
    error.value = messageOf(thrown)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <UiModal v-model:open="open" :title="t('auth.reauth.title')" :close-label="t('auth.reauth.cancel')">
    <form class="form" :aria-label="t('auth.reauth.title')" @submit.prevent="submit">
      <p class="text">{{ t('auth.reauth.text') }}</p>
      <UiInput
        v-model="code"
        :label="t('auth.mfa.codeLabel')"
        :error="error && t(error)"
        autocomplete="one-time-code"
        required
        maxlength="32"
        autofocus
      />
      <UiButton type="submit" size="lg" block :disabled="sending">{{ t('auth.reauth.submit') }}</UiButton>
    </form>
  </UiModal>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.text {
  margin: 0;
  color: var(--color-text-soft);
}
</style>
