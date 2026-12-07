<script setup lang="ts">
// Admin contests management (US-40, US-46, v1.x, T-64a).
import type { ContestSummary } from '~~/shared/contracts/contests'
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const items = ref<ContestSummary[]>([])
const error = ref<string>()
const busy = ref(false)

const slug = ref('')
const titleEn = ref('')
const titleFr = ref('')
const descriptionEn = ref('')
const descriptionFr = ref('')
const theme = ref('')
const startsAt = ref('')
const endsAt = ref('')
const blindVote = ref(false)
const cancelReasons = reactive<Record<string, string>>({})

onMounted(async () => {
  try {
    items.value = (await api.adminContests()).items
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
})

async function create() {
  if (busy.value) return
  busy.value = true
  error.value = undefined
  try {
    const created = await api.createContest({
      slug: slug.value.trim(),
      titleEn: titleEn.value.trim(),
      titleFr: titleFr.value.trim(),
      descriptionEn: descriptionEn.value.trim(),
      descriptionFr: descriptionFr.value.trim(),
      theme: theme.value.trim(),
      startsAt: new Date(startsAt.value).toISOString(),
      endsAt: new Date(endsAt.value).toISOString(),
      blindVote: blindVote.value,
      criteria: {},
    })
    items.value.unshift(created)
    slug.value = ''
    titleEn.value = ''
    titleFr.value = ''
    descriptionEn.value = ''
    descriptionFr.value = ''
    theme.value = ''
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}

async function publish(id: string) {
  busy.value = true
  try {
    const updated = await api.publishContest(id)
    const idx = items.value.findIndex((c) => c.id === id)
    if (idx >= 0) items.value[idx] = updated
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}

async function cancel(id: string) {
  const reason = (cancelReasons[id] ?? '').trim()
  if (!reason) return
  busy.value = true
  try {
    const updated = await api.cancelContest(id, { reason })
    const idx = items.value.findIndex((c) => c.id === id)
    if (idx >= 0) items.value[idx] = updated
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="admin-contests" aria-labelledby="admin-contests-title">
    <h1 id="admin-contests-title" class="title">{{ t('contests.admin.title') }}</h1>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

    <form class="form" @submit.prevent="create">
      <label class="field">
        <span>{{ t('contests.admin.slug') }}</span>
        <input v-model="slug" type="text" required class="input" />
      </label>
      <label class="field">
        <span>{{ t('contests.admin.titleEn') }}</span>
        <input v-model="titleEn" type="text" required class="input" />
      </label>
      <label class="field">
        <span>{{ t('contests.admin.titleFr') }}</span>
        <input v-model="titleFr" type="text" required class="input" />
      </label>
      <label class="field">
        <span>{{ t('contests.admin.theme') }}</span>
        <input v-model="theme" type="text" required class="input" />
      </label>
      <label class="field">
        <span>{{ t('contests.admin.descriptionEn') }}</span>
        <textarea v-model="descriptionEn" required class="input"></textarea>
      </label>
      <label class="field">
        <span>{{ t('contests.admin.descriptionFr') }}</span>
        <textarea v-model="descriptionFr" required class="input"></textarea>
      </label>
      <label class="field">
        <span>{{ t('contests.admin.startsAt') }}</span>
        <input v-model="startsAt" type="datetime-local" required class="input" />
      </label>
      <label class="field">
        <span>{{ t('contests.admin.endsAt') }}</span>
        <input v-model="endsAt" type="datetime-local" required class="input" />
      </label>
      <label class="checkbox">
        <input v-model="blindVote" type="checkbox" />
        <span>{{ t('contests.admin.blindVote') }}</span>
      </label>
      <UiButton type="submit" :disabled="busy">{{ t('contests.admin.create') }}</UiButton>
    </form>

    <ul class="list">
      <li v-for="contest in items" :key="contest.id" class="card">
        <div class="card-head">
          <strong>{{ contest.titleEn }}</strong>
          <span class="status">{{ contest.status }}</span>
        </div>
        <p class="meta">{{ contest.slug }} · {{ t('contests.admin.entries', { count: contest.entriesCount }) }}</p>
        <div class="actions">
          <UiButton v-if="contest.status === 'draft'" variant="secondary" :disabled="busy" @click="publish(contest.id)">
            {{ t('contests.admin.publish') }}
          </UiButton>
          <template v-if="contest.status !== 'closed' && contest.status !== 'cancelled'">
            <input
              v-model="cancelReasons[contest.id]"
              type="text"
              :placeholder="t('contests.admin.cancelPrompt')"
              class="input"
            />
            <UiButton variant="secondary" :disabled="busy" @click="cancel(contest.id)">
              {{ t('contests.admin.cancel') }}
            </UiButton>
          </template>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.admin-contests {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.form,
.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.input {
  min-height: var(--control-md);
  padding: var(--space-2) var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.checkbox {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  min-height: var(--control-md);
}

.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.card-head {
  display: flex;
  justify-content: space-between;
}

.meta,
.status {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>
