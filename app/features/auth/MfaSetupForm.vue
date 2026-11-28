<script setup lang="ts">
// Staff TOTP setup (US-55.2): generates a secret + QR code on mount, verifies the first 6-digit code,
// then displays the 10 single-use recovery codes once before letting the staff member continue.
import { api, ApiError, errorMessageKey } from '~/services/api'
import { drawQr } from './qr'
import { safeRedirect } from './safe-redirect'

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()

const secret = ref('')
const code = ref('')
const copied = ref(false)
const sending = ref(false)
const error = ref<string>()
const recoveryCodes = ref<string[]>()
const qrCanvas = ref<HTMLCanvasElement>()

onMounted(async () => {
  try {
    const res = await api.mfaSetup()
    secret.value = res.secret
    await nextTick()
    if (qrCanvas.value) drawQr(qrCanvas.value, res.uri)
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
})

async function copySecret() {
  if (!secret.value) return
  await navigator.clipboard?.writeText(secret.value)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

function messageOf(thrown: unknown): string {
  if (!(thrown instanceof ApiError)) return errorMessageKey(thrown)
  if (thrown.code === 'RATE_LIMITED') return 'auth.mfa.errors.rate_limited'
  if (thrown.details?.field === 'code' && thrown.details.reason === 'wrong') return 'auth.mfa.errors.wrong'
  return errorMessageKey(thrown)
}

async function submit() {
  error.value = undefined
  sending.value = true
  try {
    const res = await api.mfaVerify({ code: code.value.trim() })
    recoveryCodes.value = res.recoveryCodes
  } catch (thrown) {
    error.value = messageOf(thrown)
  } finally {
    sending.value = false
  }
}

async function finish() {
  await refreshNuxtData('me')
  const target = safeRedirect(route.query.redirect)
  await navigateTo(target === '/' ? localePath('/') : target)
}
</script>

<template>
  <div v-if="recoveryCodes" class="mfa">
    <h2 class="title">{{ t('auth.mfa.codesTitle') }}</h2>
    <p class="text">{{ t('auth.mfa.codesText') }}</p>
    <ul class="codes">
      <li v-for="rc in recoveryCodes" :key="rc" class="code-item">
        <code>{{ rc }}</code>
      </li>
    </ul>
    <UiButton size="lg" block @click="finish">
      {{ t('auth.mfa.codesDone') }}
    </UiButton>
  </div>

  <div v-else class="mfa">
    <h2 class="title">{{ t('auth.mfa.setupTitle') }}</h2>
    <p class="text">{{ t('auth.mfa.setupText') }}</p>
    <div class="qr-box">
      <canvas ref="qrCanvas" role="img" :aria-label="t('auth.mfa.setupTitle')" class="qr"></canvas>
    </div>
    <div v-if="secret" class="secret-row">
      <span class="secret-label">{{ t('auth.mfa.secretLabel') }}</span>
      <div class="secret-value">
        <code class="secret-code">{{ secret }}</code>
        <UiButton variant="secondary" size="md" @click="copySecret">
          {{ copied ? t('auth.mfa.secretCopied') : t('auth.mfa.secretCopy') }}
        </UiButton>
      </div>
    </div>
    <form class="form" :aria-label="t('auth.mfa.setupTitle')" @submit.prevent="submit">
      <UiInput
        v-model="code"
        :label="t('auth.mfa.codeLabel')"
        :placeholder="t('auth.mfa.codePlaceholder')"
        autocomplete="one-time-code"
        inputmode="numeric"
        required
        maxlength="32"
      />
      <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
      <UiButton type="submit" size="lg" block :disabled="sending || !secret">
        {{ t('auth.mfa.setupSubmit') }}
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

.qr-box {
  display: flex;
  justify-content: center;
}

.qr {
  max-width: 100%;
  border-radius: var(--radius-md);
}

.secret-row {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
}

.secret-label {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}

.secret-value {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.secret-code {
  overflow-wrap: anywhere;
  font-size: var(--text-sm);
}

.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.codes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.code-item {
  padding: var(--space-2) var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  text-align: center;
  font-size: var(--text-sm);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
