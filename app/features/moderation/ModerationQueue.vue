<script setup lang="ts">
// Moderation queue (US-52.1, US-52.2): oldest first, with the private preview of a capture, the automatic scores and
// the open reports; each item gets a reasoned decision (decision, rule of the Terms, reason told to the author).
import type { DecisionBody, QueueItem } from '~~/shared/contracts/moderation'
import {
  DECISION_REASON,
  DECISIONS,
  MODERATION_RULES,
  type Decision,
  type ModerationRule,
} from '~~/shared/domain/moderation'
import { api, ApiError, errorMessageKey } from '~/services/api'
import { SOCIAL_NAMES } from '~/features/profile/social-names'
import type { SocialPlatform } from '~~/shared/domain/social-links'

const { t } = useI18n()
const localePath = useLocalePath()

const items = ref<QueueItem[]>()
const error = ref<string>()
const done = ref<string>()
const forms = reactive<
  Record<
    string,
    { decision?: Decision | `link:${SocialPlatform}`; rule?: ModerationRule; reason: string; sending: boolean }
  >
>({})

async function load() {
  try {
    items.value = (await api.moderationQueue()).items
    for (const item of items.value) forms[item.targetId] ??= { reason: '', sending: false }
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
}
onMounted(load)

const decisionsOf = (item: QueueItem): readonly Decision[] => DECISIONS[item.targetType]

function messageOf(thrown: unknown) {
  if (thrown instanceof ApiError && thrown.details?.reason === 'undo_required') return 'moderation.undoRequired'
  return errorMessageKey(thrown)
}

const platformName = (platform: SocialPlatform) =>
  platform === 'website' ? t('profile.website') : SOCIAL_NAMES[platform]

/** An abusive link removed (US-82.6): the profile stays in the queue, its reports still to decide. */
async function removeLink(item: QueueItem, platform: SocialPlatform) {
  const form = forms[item.targetId]!
  await api.moderationRemoveLink({ userId: item.targetId, platform, rule: form.rule!, reason: form.reason.trim() })
  item.links = item.links.filter((l) => l.platform !== platform)
  form.decision = undefined
  done.value = t('moderation.linkRemoved', { platform: platformName(platform) })
}

async function decide(item: QueueItem) {
  const form = forms[item.targetId]!
  error.value = undefined
  done.value = undefined
  form.sending = true
  try {
    if (form.decision?.startsWith('link:')) return await removeLink(item, form.decision.slice(5) as SocialPlatform)
    await api.moderationDecide({
      targetType: item.targetType,
      targetId: item.targetId,
      decision: form.decision,
      rule: form.rule,
      reason: form.reason.trim(),
    } as DecisionBody)
    items.value = items.value?.filter((i) => i.targetId !== item.targetId)
    done.value = t('moderation.done', { decision: t(`moderation.decisions.${form.decision}`) })
  } catch (thrown) {
    error.value = messageOf(thrown)
  } finally {
    form.sending = false
  }
}
</script>

<template>
  <section class="queue" aria-labelledby="queue-title">
    <h1 id="queue-title" class="title">{{ t('moderation.title') }}</h1>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <p v-if="done" class="done" role="status">{{ done }}</p>
    <p v-if="items && items.length === 0" class="empty">{{ t('moderation.empty') }}</p>
    <ol v-else-if="items" class="list">
      <li v-for="item in items" :key="item.targetId">
        <article class="item" :aria-labelledby="`item-${item.targetId}`">
          <header class="head">
            <h2 :id="`item-${item.targetId}`" class="kind">
              {{ t(`moderation.targets.${item.targetType}`) }} · {{ item.author }}
            </h2>
            <p class="meta">
              {{ t(`moderation.statuses.${item.status}`) }} ·
              <time :datetime="item.since">{{ new Date(item.since).toLocaleString() }}</time>
            </p>
          </header>
          <!-- shortcut: 16:9 box for every capture, the queue has no dimensions; send them if previews look odd -->
          <UiWowImage
            v-if="item.targetType === 'photo' && item.photoId"
            :photo-id="item.photoId"
            :alt="t('moderation.preview', { title: item.text ?? t('notifications.untitled') })"
            :width="1600"
            :height="900"
            sizes="(min-width: 768px) 320px, 100vw"
            preview
            class="preview"
          />
          <p v-if="item.text" class="text">{{ item.text }}</p>
          <NuxtLink v-if="item.targetType === 'profile'" :to="localePath(`/u/${item.author}`)">
            {{ t('moderation.openProfile') }}
          </NuxtLink>
          <NuxtLink v-else-if="item.photoId" :to="localePath(`/p/${item.photoId}`)">
            {{ t('moderation.openCapture') }}
          </NuxtLink>
          <dl v-if="item.scores" class="scores">
            <template v-for="(value, name) in item.scores" :key="name">
              <dt>{{ name }}</dt>
              <dd>{{ typeof value === 'number' ? value.toFixed(2) : String(value) }}</dd>
            </template>
          </dl>
          <ul v-if="item.reports.length" class="reports" :aria-label="t('moderation.reports')">
            <li v-for="(report, index) in item.reports" :key="index">
              {{ t(`reports.reasons.${report.reason}`) }}
              <span v-if="!report.eligible" class="badge">{{ t('moderation.notEligible') }}</span>
              <span v-if="report.comment" class="comment">« {{ report.comment }} »</span>
            </li>
          </ul>
          <form class="form" @submit.prevent="decide(item)">
            <fieldset class="choices">
              <legend class="legend">{{ t('moderation.decision') }}</legend>
              <label v-for="decision in decisionsOf(item)" :key="decision" class="choice">
                <input v-model="forms[item.targetId]!.decision" type="radio" :value="decision" required />
                {{ t(`moderation.decisions.${decision}`) }}
              </label>
              <!-- US-82.6: each link of a reported profile can be removed, with the same reason and rule -->
              <label v-for="link in item.links" :key="link.platform" class="choice">
                <input
                  v-model="forms[item.targetId]!.decision"
                  type="radio"
                  :value="`link:${link.platform}`"
                  required
                />
                {{ t('moderation.removeLink', { platform: platformName(link.platform), handle: link.handle }) }}
              </label>
            </fieldset>
            <label class="field">
              <span class="legend">{{ t('moderation.rule') }}</span>
              <select v-model="forms[item.targetId]!.rule" class="select" required>
                <option v-for="rule in MODERATION_RULES" :key="rule" :value="rule">
                  {{ t(`reports.reasons.${rule}`) }}
                </option>
              </select>
            </label>
            <UiInput
              v-model="forms[item.targetId]!.reason"
              multiline
              rows="2"
              :label="t('moderation.reason')"
              :hint="t('moderation.reasonHint')"
              :minlength="DECISION_REASON.min"
              :maxlength="DECISION_REASON.max"
              required
            />
            <UiButton type="submit" :disabled="forms[item.targetId]!.sending">{{ t('moderation.submit') }}</UiButton>
          </form>
        </article>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.queue,
.list,
.item,
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.list,
.reports {
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
}

.kind {
  margin: 0;
  font-size: var(--text-lg);
}

.meta,
.empty,
.done {
  margin: 0;
  color: var(--color-text-soft);
}

.text {
  margin: 0;
  overflow-wrap: anywhere;
}

.preview {
  max-width: 20rem;
  border-radius: var(--radius-md);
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

.badge,
.comment {
  margin-left: var(--space-2);
  color: var(--color-text-soft);
  font-size: var(--text-sm);
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  border: 0;
}

.choice {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  min-height: var(--control-md);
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
