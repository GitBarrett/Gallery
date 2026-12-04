<script setup lang="ts">
// Email appeal (US-52.6): the capture found from its address or identifier, its raw automatic scores, and the undo of
// its removal with the reason told to its author (Digital Services Act). The files come back within seconds.
import type { QueueItem } from '~~/shared/contracts/moderation'
import { DECISION_REASON, MODERATION_RULES, type ModerationRule } from '~~/shared/domain/moderation'
import { api, ApiError, errorMessageKey } from '~/services/api'

const { t } = useI18n()

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const address = ref('')
const capture = ref<QueueItem>()
const rule = ref<ModerationRule>()
const reason = ref('')
const sending = ref(false)
const error = ref<string>()
const done = ref<string>()

function messageOf(thrown: unknown) {
  const reasonOf = thrown instanceof ApiError ? thrown.details?.reason : undefined
  if (reasonOf === 'not_removed' || reasonOf === 'trash_purged') return `moderation.appeal.${reasonOf}`
  if (thrown instanceof ApiError && thrown.code === 'NOT_FOUND') return 'moderation.appeal.notFound'
  return errorMessageKey(thrown)
}

async function find() {
  error.value = undefined
  done.value = undefined
  capture.value = undefined
  const id = address.value.match(UUID)?.[0]
  if (!id) {
    error.value = 'moderation.appeal.notFound'
    return
  }
  try {
    capture.value = await api.moderationCapture(id)
  } catch (thrown) {
    error.value = messageOf(thrown)
  }
}

async function undo() {
  if (!capture.value || !rule.value) return
  error.value = undefined
  sending.value = true
  try {
    await api.moderationUndo({ photoId: capture.value.targetId, rule: rule.value, reason: reason.value.trim() })
    done.value = t('moderation.appeal.done')
    capture.value = { ...capture.value, status: 'published' }
  } catch (thrown) {
    error.value = messageOf(thrown)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <section class="appeal" aria-labelledby="appeal-title">
    <h2 id="appeal-title" class="title">{{ t('moderation.appeal.title') }}</h2>
    <form class="find" role="search" @submit.prevent="find">
      <UiInput v-model="address" :label="t('moderation.appeal.address')" required maxlength="200" />
      <UiButton type="submit" variant="secondary">{{ t('moderation.appeal.find') }}</UiButton>
    </form>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <p v-if="done" class="done" role="status">{{ done }}</p>
    <div v-if="capture" class="capture">
      <p class="meta">
        {{ capture.text ?? t('notifications.untitled') }} · {{ capture.author }} ·
        {{ t(`moderation.statuses.${capture.status}`) }}
      </p>
      <dl v-if="capture.scores" class="scores">
        <template v-for="(value, name) in capture.scores" :key="name">
          <dt>{{ name }}</dt>
          <dd>{{ typeof value === 'number' ? value.toFixed(2) : String(value) }}</dd>
        </template>
      </dl>
      <form v-if="capture.status === 'rejected'" class="form" @submit.prevent="undo">
        <label class="field">
          <span class="legend">{{ t('moderation.rule') }}</span>
          <select v-model="rule" class="select" required>
            <option v-for="r in MODERATION_RULES" :key="r" :value="r">{{ t(`reports.reasons.${r}`) }}</option>
          </select>
        </label>
        <UiInput
          v-model="reason"
          multiline
          rows="2"
          :label="t('moderation.reason')"
          :hint="t('moderation.reasonHint')"
          :minlength="DECISION_REASON.min"
          :maxlength="DECISION_REASON.max"
          required
        />
        <UiButton type="submit" :disabled="sending">{{ t('moderation.appeal.undo') }}</UiButton>
      </form>
    </div>
  </section>
</template>

<style scoped>
.appeal,
.capture,
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.appeal {
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-lg);
}

.title {
  margin: 0;
  font-size: var(--text-lg);
}

.find {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: end;
}

.meta,
.done {
  margin: 0;
  color: var(--color-text-soft);
}

.scores {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-1) var(--space-3);
  margin: 0;
  font-size: var(--text-sm);
}

.scores dd {
  margin: 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.legend {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}

.select {
  min-height: var(--control-md);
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
</style>
