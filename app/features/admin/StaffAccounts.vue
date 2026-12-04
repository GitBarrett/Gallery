<script setup lang="ts">
// Staff accounts (US-55.1, US-55.5): search by username, role change and TOTP reset by an admin. A refusal for want
// of a recent reauthentication opens the dialog, then the action runs again (US-55.4).
import type { AdminUser } from '~~/shared/contracts/admin'
import ReauthDialog from '~/features/auth/ReauthDialog.vue'
import { api, ApiError, errorMessageKey } from '~/services/api'

const props = defineProps<{ myId: string; admin: boolean }>()
const { t } = useI18n()

const ROLES = ['user', 'moderator', 'admin'] as const
const query = ref('')
const items = ref<AdminUser[]>()
const error = ref<string>()
const done = ref<string>()
const reauthOpen = ref(false)
let pending: (() => Promise<void>) | undefined

async function search() {
  error.value = undefined
  try {
    items.value = (await api.adminUsers(query.value.trim())).items
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
}

/** Runs the action; without a recent reauthentication, asks for it and runs it again once done. */
async function sensitive(action: () => Promise<void>) {
  error.value = undefined
  done.value = undefined
  try {
    await action()
  } catch (thrown) {
    if (thrown instanceof ApiError && thrown.details?.reason === 'reauth_required') {
      pending = action
      reauthOpen.value = true
    } else if (thrown instanceof ApiError && thrown.details?.reason === 'last_admin')
      error.value = 'admin.staff.lastAdmin'
    else error.value = errorMessageKey(thrown)
  }
}

async function setRole(user: AdminUser, select: HTMLSelectElement) {
  const role = select.value as AdminUser['role']
  await sensitive(async () => {
    const updated = await api.adminSetRole(user.id, role)
    items.value = items.value?.map((u) => (u.id === updated.id ? updated : u))
    done.value = t('admin.staff.roleDone', { username: user.username, role: t(`admin.roles.${role}`) })
  })
  // A refused change shows the current role again; one waiting for the reauthentication keeps the choice
  // shortcut: a dialog closed without reauthenticating leaves the choice shown until the next search
  if (!pending) select.value = items.value?.find((u) => u.id === user.id)?.role ?? user.role
}

function resetMfa(user: AdminUser) {
  return sensitive(async () => {
    await api.adminResetMfa(user.id)
    done.value = t('admin.staff.resetDone', { username: user.username })
  })
}

/** US-53.4: an admin lifts a ban with a reason; the account is active again. */
const liftFor = ref<string>()
const liftReason = ref('')
function liftBan(user: AdminUser) {
  return sensitive(async () => {
    await api.moderationLiftBan({ userId: user.id, reason: liftReason.value.trim() })
    items.value = items.value?.map((u) => (u.id === user.id ? { ...u, status: 'active' } : u))
    liftFor.value = undefined
    liftReason.value = ''
    done.value = t('admin.staff.liftDone', { username: user.username })
  })
}

async function reauthenticated() {
  const action = pending
  pending = undefined
  if (action) await sensitive(action)
}
</script>

<template>
  <section class="staff" aria-labelledby="staff-title">
    <h2 id="staff-title" class="title">{{ t('admin.staff.title') }}</h2>
    <form class="search" role="search" @submit.prevent="search">
      <UiInput v-model="query" :label="t('admin.staff.search')" required maxlength="64" />
      <UiButton type="submit" variant="secondary">{{ t('admin.staff.searchSubmit') }}</UiButton>
    </form>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <p v-if="done" class="done" role="status">{{ done }}</p>
    <p v-if="items && items.length === 0" class="empty">{{ t('admin.staff.none') }}</p>
    <ul v-else-if="items" class="list">
      <li v-for="user in items" :key="user.id" class="row">
        <span class="name">{{ user.username }}</span>
        <label v-if="props.admin && user.id !== props.myId" class="role">
          <span class="visually-hidden">{{ t('admin.staff.roleOf', { username: user.username }) }}</span>
          <select class="select" :value="user.role" @change="setRole(user, $event.target as HTMLSelectElement)">
            <option v-for="role in ROLES" :key="role" :value="role">{{ t(`admin.roles.${role}`) }}</option>
          </select>
        </label>
        <span v-else class="role">{{ t(`admin.roles.${user.role}`) }}</span>
        <UiButton
          v-if="props.admin && user.role !== 'user' && user.id !== props.myId"
          variant="secondary"
          @click="resetMfa(user)"
        >
          {{ t('admin.staff.resetMfa') }}
        </UiButton>
        <UiButton
          v-if="props.admin && user.status === 'banned' && liftFor !== user.id"
          variant="secondary"
          @click="liftFor = user.id"
        >
          {{ t('admin.staff.liftBan') }}
        </UiButton>
        <form v-if="liftFor === user.id" class="lift" @submit.prevent="liftBan(user)">
          <UiInput v-model="liftReason" :label="t('admin.staff.liftReason')" required minlength="10" maxlength="500" />
          <UiButton type="submit">{{ t('admin.staff.liftBan') }}</UiButton>
        </form>
      </li>
    </ul>
    <ReauthDialog v-model:open="reauthOpen" @done="reauthenticated" />
  </section>
</template>

<style scoped>
.staff {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.search {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: end;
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
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-3);
  align-items: center;
  padding: var(--space-2) var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
}

.lift {
  display: flex;
  flex-wrap: wrap;
  flex-basis: 100%;
  gap: var(--space-2);
  align-items: end;
}

.name {
  flex: 1 1 10rem;
  font-weight: var(--weight-semibold);
  overflow-wrap: anywhere;
}

.select {
  min-height: 44px;
  padding: 0 var(--space-3);
  padding-inline-end: var(--space-5); /* the native arrow as far from the edge as the text */
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: inherit;
  font: inherit;
}

.error {
  margin: 0;
  color: var(--color-danger);
}

.done,
.empty {
  margin: 0;
  color: var(--color-text-soft);
}
</style>
