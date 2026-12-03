<script setup lang="ts">
// Account deletion in the settings (US-09.1, reauthentication of 08-securite.md § 3), no mockup: design system only.
// The password confirms it; an account without one signs in again at its Google or Battle.net account, which comes
// back here with 5 min to delete. Then signed out, as at sign-out (US-64.4).
import type { AccountResponse } from '~~/shared/contracts/auth'
import { api, ApiError, errorMessageKey } from '~/services/api'

const { t, locale } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const account = ref<AccountResponse>()
const password = ref('')
const sending = ref(false)
const error = ref<string>()
// Back from an OAuth reauthentication: /settings?reauth=ok|failed#delete-account
const reauthed = computed(() => route.query.reauth === 'ok')

onMounted(async () => {
  if (route.query.reauth === 'failed') error.value = 'settings.deletion.reauthFailed'
  try {
    account.value = await api.account()
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
})

function messageOf(thrown: unknown): string {
  if (thrown instanceof ApiError && thrown.details?.field === 'password') return 'settings.deletion.wrongPassword'
  if (thrown instanceof ApiError && thrown.details?.reason === 'reauth_required') return 'settings.deletion.expired'
  return errorMessageKey(thrown)
}

async function remove() {
  error.value = undefined
  sending.value = true
  try {
    if (account.value?.hasPassword) await api.reauth({ password: password.value })
    await api.deleteAccount()
    navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_USER_CACHES' })
    await refreshNuxtData('me')
    await navigateTo(localePath('/cancel-deletion?requested=1'))
  } catch (thrown) {
    error.value = messageOf(thrown)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <section id="delete-account" class="deletion" aria-labelledby="deletion-title">
    <h2 id="deletion-title" class="title">{{ t('settings.deletion.title') }}</h2>
    <p class="text">{{ t('settings.deletion.text') }}</p>
    <form v-if="account?.hasPassword" class="form" :aria-label="t('settings.deletion.title')" @submit.prevent="remove">
      <UiInput
        v-model="password"
        type="password"
        :reveal="{ show: t('auth.reveal.show'), hide: t('auth.reveal.hide') }"
        :label="t('settings.deletion.password')"
        autocomplete="current-password"
        required
        maxlength="512"
      />
      <UiButton type="submit" :disabled="sending">{{ t('settings.deletion.submit') }}</UiButton>
    </form>
    <div v-else-if="account" class="form">
      <UiButton v-if="reauthed" :disabled="sending" @click="remove">{{ t('settings.deletion.submit') }}</UiButton>
      <template v-else>
        <p class="text">{{ t('settings.deletion.oauth') }}</p>
        <!-- A navigation, not a client route: the OAuth leg is a server route (as OAuthButtons) -->
        <a
          v-for="provider in account.providers"
          :key="provider"
          class="provider"
          :href="`/auth/${provider}?reauth=1&locale=${locale}`"
        >
          {{ t('settings.deletion.confirmWith', { provider: t(`settings.linked.${provider}`) }) }}
        </a>
      </template>
    </div>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
  </section>
</template>

<style scoped>
.deletion,
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.form {
  align-items: flex-start;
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

/* US-67.5: a touch target of 44 px */
.provider {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
  color: var(--color-accent);
  font-weight: var(--weight-semibold);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>
