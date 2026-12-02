<script setup lang="ts">
// /cancel-deletion (US-09.1, US-09.4), no mockup: design system only. `?requested=1` after the deletion: the account
// is hidden and will be purged in 30 days, the cancel link was emailed. `#<token>`, the link of that email: cancels
// the deletion; the token stays in the fragment (never in a server log) and leaves the address bar once read.
import { api, ApiError, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
type State = 'requested' | 'checking' | 'done' | 'expired' | 'invalid' | 'error'
const state = ref<State>(route.query.requested ? 'requested' : 'checking')
const error = ref<string>()

onMounted(async () => {
  if (state.value === 'requested') return
  const token = window.location.hash.slice(1)
  history.replaceState(history.state, '', window.location.pathname)
  if (!token) return void (state.value = 'invalid')
  try {
    await api.cancelDeletion({ token })
    state.value = 'done'
  } catch (thrown) {
    const reason = thrown instanceof ApiError && thrown.details?.field === 'token' ? thrown.details.reason : undefined
    if (reason === 'expired' || reason === 'invalid') state.value = reason
    else {
      state.value = 'error'
      error.value = errorMessageKey(thrown)
    }
  }
})
</script>

<template>
  <div class="cancel">
    <h1 id="cancel-title" class="title">{{ t('auth.cancelDeletion.title') }}</h1>
    <p v-if="state === 'checking'" role="status" class="text">{{ t('auth.cancelDeletion.checking') }}</p>
    <p v-else-if="state === 'requested' || state === 'done'" role="status" class="text">
      {{ t(`auth.cancelDeletion.${state}`) }}
    </p>
    <p v-else-if="state === 'error'" role="alert" class="text">{{ t(error!) }}</p>
    <p v-else role="alert" class="text">{{ t(`auth.cancelDeletion.${state}`) }}</p>
    <UiButton v-if="state === 'done'" :to="localePath('/signin')">{{ t('auth.cancelDeletion.signIn') }}</UiButton>
    <UiButton v-else-if="state !== 'checking'" variant="secondary" :to="localePath('/')">
      {{ t('auth.cancelDeletion.home') }}
    </UiButton>
  </div>
</template>

<style scoped>
.cancel {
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
</style>
