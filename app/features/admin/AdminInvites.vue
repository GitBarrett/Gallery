<script setup lang="ts">
// Admin invitations & waiting list (/admin/invites, US-56.4, US-56.5).
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const email = ref('')
const busy = ref(false)
const sent = ref(false)
const error = ref<string>()

// The visitor's cookies on the server-side call: without them, a preview answers with Cloudflare Access
const fetch = useRequestFetch()
const { data, refresh } = await useAsyncData('admin-waitlist', () => api.adminWaitlist(fetch))

async function sendInvite() {
  error.value = undefined
  sent.value = false
  busy.value = true
  try {
    await api.adminInvite({ email: email.value.trim(), locale: 'en' })
    email.value = ''
    sent.value = true
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}

async function promote(id: string) {
  error.value = undefined
  try {
    await api.adminPromoteWaitlist(id)
    await refresh()
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
}
</script>

<template>
  <section class="invites" aria-labelledby="invites-title">
    <h1 id="invites-title" class="title">{{ t('adminInvites.title') }}</h1>
    <form class="form" @submit.prevent="sendInvite">
      <UiInput v-model="email" :label="t('adminInvites.email')" type="email" required maxlength="254" />
      <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
      <p v-if="sent" class="status" role="status">{{ t('adminInvites.sent') }}</p>
      <UiButton type="submit" :disabled="busy">{{ t('adminInvites.send') }}</UiButton>
    </form>

    <h2 class="subtitle">{{ t('adminInvites.waitlistTitle') }}</h2>
    <p v-if="!(data?.entries.length ?? 0)" class="empty">{{ t('adminInvites.empty') }}</p>
    <ul v-else class="list">
      <li v-for="entry in data?.entries ?? []" :key="entry.id" class="row">
        <span>{{ entry.email }} ({{ entry.locale }})</span>
        <UiButton variant="secondary" @click="promote(entry.id)">{{ t('adminInvites.promote') }}</UiButton>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.invites,
.form,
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

.subtitle {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-lg);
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
  align-items: center;
  justify-content: space-between;
}

.status {
  margin: 0;
  color: var(--color-text-soft);
}

.empty {
  margin: 0;
  color: var(--color-text-muted);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
