<script setup lang="ts">
// Secret quests admin (/admin/secrets, US-81.6, v1.x, T-74).
import type { AdminSecretQuestView } from '~~/shared/contracts/secrets'
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const items = ref<AdminSecretQuestView[]>([])
const error = ref<string>()
const busy = ref(false)

const slug = ref('')
const titleEn = ref('')
const titleFr = ref('')
const badgeKey = ref('secret_keeper')

const stepOrder = ref(1)
const stepAnswer = ref('')
const stepClueEn = ref('')
const stepClueFr = ref('')

onMounted(async () => {
  try {
    items.value = (await api.adminSecrets()).items
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
})

async function create() {
  if (busy.value) return
  busy.value = true
  error.value = undefined
  try {
    const created = await api.createSecretQuest({
      slug: slug.value.trim(),
      titleEn: titleEn.value.trim(),
      titleFr: titleFr.value.trim(),
      badgeKey: badgeKey.value.trim(),
    })
    items.value.unshift(created)
    slug.value = ''
    titleEn.value = ''
    titleFr.value = ''
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}

async function addStep(questId: string) {
  if (busy.value || !stepAnswer.value.trim()) return
  busy.value = true
  error.value = undefined
  try {
    await api.addSecretStep(questId, {
      stepOrder: stepOrder.value,
      triggerType: 'text',
      answer: stepAnswer.value.trim(),
      clueEn: stepClueEn.value.trim(),
      clueFr: stepClueFr.value.trim(),
    })
    stepAnswer.value = ''
    stepClueEn.value = ''
    stepClueFr.value = ''
    items.value = (await api.adminSecrets()).items
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}

async function setStatus(questId: string, status: 'active' | 'closed') {
  busy.value = true
  try {
    const updated = await api.setSecretQuestStatus(questId, { status })
    const idx = items.value.findIndex((q) => q.id === questId)
    if (idx >= 0) items.value[idx] = updated
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="admin-secrets" aria-labelledby="admin-secrets-title">
    <h1 id="admin-secrets-title" class="title">{{ t('secretsAdmin.title') }}</h1>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

    <form class="form" @submit.prevent="create">
      <label class="field">
        <span>{{ t('secretsAdmin.slug') }}</span>
        <input v-model="slug" type="text" required class="input" />
      </label>
      <label class="field">
        <span>{{ t('secretsAdmin.titleEn') }}</span>
        <input v-model="titleEn" type="text" required class="input" />
      </label>
      <label class="field">
        <span>{{ t('secretsAdmin.titleFr') }}</span>
        <input v-model="titleFr" type="text" required class="input" />
      </label>
      <label class="field">
        <span>{{ t('secretsAdmin.badgeKey') }}</span>
        <input v-model="badgeKey" type="text" required class="input" />
      </label>
      <UiButton type="submit" :disabled="busy">{{ t('secretsAdmin.create') }}</UiButton>
    </form>

    <ul class="list">
      <li v-for="q in items" :key="q.id" class="card">
        <div class="head">
          <strong>{{ q.titleEn }}</strong>
          <span class="meta">{{ q.status }} · {{ t('secretsAdmin.steps', { count: q.stepsCount }) }}</span>
        </div>
        <div class="actions">
          <UiButton v-if="q.status === 'draft'" variant="secondary" :disabled="busy" @click="setStatus(q.id, 'active')">
            {{ t('secretsAdmin.activate') }}
          </UiButton>
          <UiButton
            v-if="q.status === 'active'"
            variant="secondary"
            :disabled="busy"
            @click="setStatus(q.id, 'closed')"
          >
            {{ t('secretsAdmin.close') }}
          </UiButton>
        </div>
        <form class="step-form" @submit.prevent="addStep(q.id)">
          <input v-model.number="stepOrder" type="number" min="1" required class="input" />
          <input v-model="stepAnswer" type="text" required :placeholder="t('secretsAdmin.answer')" class="input" />
          <input v-model="stepClueEn" type="text" required :placeholder="t('secretsAdmin.clueEn')" class="input" />
          <input v-model="stepClueFr" type="text" required :placeholder="t('secretsAdmin.clueFr')" class="input" />
          <UiButton type="submit" variant="secondary" :disabled="busy">{{ t('secretsAdmin.addStep') }}</UiButton>
        </form>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.admin-secrets,
.form,
.list,
.step-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.input {
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.head,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  justify-content: space-between;
}

.meta {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>
