<script setup lang="ts">
// Staff MFA challenge (US-55.2, US-55.5): prompts for a 6-digit TOTP code or a single-use recovery code.
import { api, ApiError, errorMessageKey } from '~/services/api'
import { safeRedirect } from './safe-redirect'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()

const code = ref('')
const sending = ref(false)
const error = ref<string>()

function messageOf(thrown: unknown): string {
  if (!(thrown instanceof ApiError)) return errorMessageKey(thrown)
  if (thrown.code === 'RATE_LIMITED') return 'auth.mfa.errors.rate_limited'
  if (thrown.details?.field === 'code' && thrown.details.reason === 'wrong') return 'auth.mfa.errors.wrong'
  if (thrown.details?.reason === 'mfa_setup_required') return 'auth.mfa.errors.setup_required'
  return errorMessageKey(thrown)
}

async function submit() {
  error.value = undefined
  sending.value = true
  try {
    await api.mfaChallenge({ code: code.value.trim() })
    await refreshNuxtData('me')
    const target = safeRedirect(route.query.redirect)
    await navigateTo(target === '/' ? localePath('/') : target)
  } catch (thrown) {
    error.value = messageOf(thrown)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="mfa">
    <h2 class="title">{{ t('auth.mfa.challengeTitle') }}</h2>
    <p class="text">{{ t('auth.mfa.challengeText') }}</p>
    <form class="form" :aria-label="t('auth.mfa.challengeTitle')" @submit.prevent="submit">
      <UiInput
        v-model="code"
        :label="t('auth.mfa.codeLabel')"
        :placeholder="t('auth.mfa.challengeCodePlaceholder')"
        autocomplete="one-time-code"
        required
        maxlength="32"
      />
      <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
      <UiButton type="submit" size="lg" block :disabled="sending">
        {{ t('auth.mfa.challengeSubmit') }}
      </UiButton>
    </form>
  </div>
</template>

<style scoped>
.mfa {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.text {
  margin: 0;
  color: var(--color-text-soft);
}

.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
