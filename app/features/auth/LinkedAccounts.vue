<script setup lang="ts">
// Linked accounts in the settings (US-07.4), no mockup: design system only. Each provider says whether it is linked;
// a linked one can be unlinked unless it is the last way to sign in. Linking happens at sign-in (US-02.3).
// Unlinking asks for a reauthentication of less than 5 min (ASVS E5): the password, or for an account without one a
// new pass at one of its providers, which comes back here (/settings?linked=ok#linked-accounts).
import type { AccountResponse } from '~~/shared/contracts/auth'
import { api, ApiError, errorMessageKey } from '~/services/api'

type Provider = AccountResponse['providers'][number]
const PROVIDERS: Provider[] = ['google', 'battlenet']

const { t, locale } = useI18n()
const route = useRoute()
const account = ref<AccountResponse>()
const providers = ref<Provider[]>()
const error = ref<string>()
const unlinked = ref<Provider>()
const confirming = ref<Provider>() // waiting for the reauthentication
const password = ref('')
const sending = ref(false)
const reauthed = route.query.linked === 'ok'

onMounted(async () => {
  if (route.query.linked === 'failed') error.value = t('settings.deletion.reauthFailed')
  try {
    account.value = await api.account()
    providers.value = account.value.providers
  } catch (thrown) {
    error.value = t(errorMessageKey(thrown))
  }
})

function messageOf(thrown: unknown): string {
  const reason = thrown instanceof ApiError ? thrown.details?.reason : undefined
  if (reason === 'last_sign_in_method') return t('settings.linked.last')
  if (thrown instanceof ApiError && thrown.details?.field === 'password') return t('settings.deletion.wrongPassword')
  return t(errorMessageKey(thrown))
}

async function unlink(provider: Provider) {
  sending.value = true
  error.value = unlinked.value = undefined
  try {
    if (confirming.value === provider && account.value?.hasPassword) await api.reauth({ password: password.value })
    await api.unlinkOAuth(provider)
    providers.value = providers.value?.filter((p) => p !== provider)
    unlinked.value = provider
    confirming.value = undefined
    password.value = ''
  } catch (thrown) {
    if (thrown instanceof ApiError && thrown.details?.reason === 'reauth_required') confirming.value = provider
    else error.value = messageOf(thrown)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <section id="linked-accounts" class="linked" aria-labelledby="linked-title">
    <h2 id="linked-title" class="title">{{ t('settings.linked.title') }}</h2>
    <ul v-if="providers" class="list">
      <li v-for="provider in PROVIDERS" :key="provider" class="provider">
        <span class="name">{{ t(`settings.linked.${provider}`) }}</span>
        <UiButton
          v-if="providers.includes(provider)"
          variant="ghost"
          :disabled="sending"
          :aria-label="t('settings.linked.unlinkLabel', { provider: t(`settings.linked.${provider}`) })"
          @click="unlink(provider)"
        >
          {{ t('settings.linked.unlink') }}
        </UiButton>
        <span v-else class="state">{{ t('settings.linked.none') }}</span>
      </li>
    </ul>
    <form
      v-if="confirming && account?.hasPassword"
      class="confirm"
      :aria-label="t('settings.linked.submit', { provider: t(`settings.linked.${confirming}`) })"
      @submit.prevent="unlink(confirming)"
    >
      <UiInput
        v-model="password"
        type="password"
        :reveal="{ show: t('auth.reveal.show'), hide: t('auth.reveal.hide') }"
        :label="t('settings.deletion.password')"
        autocomplete="current-password"
        required
        maxlength="512"
      />
      <UiButton type="submit" :disabled="sending">
        {{ t('settings.linked.submit', { provider: t(`settings.linked.${confirming}`) }) }}
      </UiButton>
    </form>
    <div v-else-if="confirming && account" class="confirm">
      <p class="state">{{ t('settings.deletion.oauth') }}</p>
      <!-- A navigation, not a client route: the OAuth leg is a server route (as OAuthButtons) -->
      <a
        v-for="provider in account.providers"
        :key="provider"
        class="provider-link"
        :href="`/auth/${provider}?reauth=linked&locale=${locale}`"
      >
        {{ t('settings.deletion.confirmWith', { provider: t(`settings.linked.${provider}`) }) }}
      </a>
    </div>
    <p v-if="reauthed && !unlinked" class="saved" role="status">{{ t('settings.linked.reauthed') }}</p>
    <p v-if="unlinked" class="saved" role="status">
      {{ t('settings.linked.done', { provider: t(`settings.linked.${unlinked}`) }) }}
    </p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.linked {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.provider {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: var(--control-md);
}

.name {
  font-weight: var(--weight-semibold);
}

.confirm {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
}

.provider-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
}

.state,
.saved {
  margin: 0;
  color: var(--color-text-soft);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>
