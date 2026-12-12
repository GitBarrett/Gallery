<script setup lang="ts">
// Contest detail & participation (US-41, US-42.1, US-46.2, US-12.4, v1.x, T-64b).
import { api, errorMessageKey } from '~/services/api'

const props = defineProps<{ slug: string }>()
const { t, locale } = useI18n()
const localePath = useLocalePath()
const fetch = useRequestFetch()
const { me } = await useMe()

const [{ data: contest }, { data: entries, refresh: refreshEntries }] = await Promise.all([
  useAsyncData(`contest:${props.slug}`, () => api.contest(props.slug, fetch)),
  useAsyncData(`contest-entries:${props.slug}`, () => api.contestEntries(props.slug, fetch)),
])
if (!contest.value) throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })

const eligibility =
  me.value && contest.value.status === 'open'
    ? await useAsyncData(`contest-eligibility:${props.slug}`, () =>
        api.contestEligibility(props.slug, fetch).catch(() => null),
      )
    : undefined

const dialog = ref<HTMLDialogElement>()
const busy = ref(false)
const error = ref<string>()
const statusMsg = ref<string>()
const selectedPhotoId = ref<string>()

const title = computed(() => (locale.value === 'fr' ? contest.value!.titleFr : contest.value!.titleEn))
const description = computed(() =>
  locale.value === 'fr' ? contest.value!.descriptionFr : contest.value!.descriptionEn,
)
const memberReason = computed(() => eligibility?.data.value?.memberReason ?? null)
const canParticipate = computed(
  () => contest.value?.status === 'open' && Boolean(me.value) && (eligibility?.data.value?.memberEligible ?? false),
)
const hasActiveEntry = computed(() => eligibility?.data.value?.hasActiveEntry ?? false)
const candidates = computed(() => eligibility?.data.value?.captures ?? [])
const anyEligible = computed(() => candidates.value.some((c) => c.eligible))
// A visitor signs in, then comes back to this contest (the sign-in page reads ?redirect=, as the verify-email page)
const signinTo = computed(
  () => `${localePath('/signin')}?redirect=${encodeURIComponent(localePath(`/contests/${props.slug}`))}`,
)

function openQuest() {
  error.value = undefined
  statusMsg.value = undefined
  dialog.value?.showModal()
}

async function submit() {
  if (!selectedPhotoId.value || busy.value) return
  busy.value = true
  error.value = undefined
  try {
    await api.submitContestEntry(props.slug, { photoId: selectedPhotoId.value })
    statusMsg.value = t('contests.submitted')
    dialog.value?.close()
    await Promise.all([refreshEntries(), eligibility?.refresh()])
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}

async function withdraw() {
  if (busy.value) return
  busy.value = true
  error.value = undefined
  try {
    await api.withdrawContestEntry(props.slug)
    await Promise.all([refreshEntries(), eligibility?.refresh()])
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section v-if="contest" class="contest" aria-labelledby="contest-title">
    <header class="header">
      <div class="title-row">
        <h1 id="contest-title" class="title">{{ title }}</h1>
        <span class="badge">{{ contest.status === 'cancelled' ? t('contests.cancelledBadge') : contest.status }}</span>
      </div>
      <p class="theme">{{ contest.theme }}</p>
      <p class="description">{{ description }}</p>

      <p v-if="contest.status === 'cancelled'" class="cancelled" role="status">
        {{ t('contests.cancelReason', { reason: contest.cancelReason ?? '' }) }}
      </p>

      <div v-else-if="contest.status === 'open' && me" class="quest-actions">
        <template v-if="hasActiveEntry">
          <UiButton variant="secondary" :disabled="busy" @click="withdraw">{{ t('contests.withdraw') }}</UiButton>
        </template>
        <template v-else>
          <UiButton :disabled="!canParticipate || busy" @click="openQuest">{{ t('contests.acceptQuest') }}</UiButton>
          <p v-if="memberReason" class="reason">{{ t(`contests.memberReasons.${memberReason}`) }}</p>
        </template>
      </div>

      <div v-else-if="contest.status === 'open'" class="quest-actions">
        <UiButton :to="signinTo">{{ t('contests.signinToEnter') }}</UiButton>
      </div>
    </header>

    <p v-if="statusMsg" class="status" role="status">{{ statusMsg }}</p>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

    <ul v-if="contest.status !== 'cancelled' && entries?.items.length" class="entries">
      <li v-for="entry in entries.items" :key="entry.id" class="entry">
        <span v-if="entry.rank" class="rank">#{{ entry.rank }}</span>
        <NuxtLink
          v-if="entry.photoId && !entry.photoRemoved"
          :to="localePath(`/p/${entry.photoId}`)"
          class="entry-title"
        >
          {{ entry.title }}
        </NuxtLink>
        <span v-else class="removed">{{ t('contests.captureRemoved') }}</span>
        <span class="entry-author">{{ entry.author.username }}</span>
        <span v-if="entry.score !== null" class="entry-score">{{ entry.score }}</span>
      </li>
    </ul>

    <dialog ref="dialog" class="dialog" :aria-labelledby="`quest-${slug}`" @click.self="dialog?.close()">
      <div class="dialog-body">
        <header class="dialog-head">
          <h2 :id="`quest-${slug}`" class="dialog-title">{{ t('contests.chooseCapture') }}</h2>
          <button type="button" class="close" :aria-label="t('contests.close')" @click="dialog?.close()">×</button>
        </header>
        <ul class="candidates">
          <li v-for="cap in eligibility?.data.value?.captures ?? []" :key="cap.id" class="candidate">
            <label class="candidate-label">
              <input
                v-model="selectedPhotoId"
                type="radio"
                name="contest-photo"
                :value="cap.id"
                :disabled="!cap.eligible"
              />
              <span>{{ cap.title }}</span>
            </label>
            <span v-if="!cap.eligible && cap.reason" class="candidate-reason">
              {{ t(`contests.captureReasons.${cap.reason}`) }}
            </span>
          </li>
        </ul>
        <p v-if="!candidates.length" class="reason">{{ t('contests.noCapture') }}</p>
        <p v-else-if="!anyEligible" class="reason">{{ t('contests.noEligibleCapture') }}</p>
        <UiButton v-if="!anyEligible" variant="secondary" :to="localePath('/upload')">{{
          t('contests.uploadCapture')
        }}</UiButton>
        <UiButton :disabled="!selectedPhotoId || busy" @click="submit">{{ t('contests.submit') }}</UiButton>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.contest {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.header {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.title-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.badge {
  padding: var(--space-1) var(--space-2);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: var(--text-xs);
}

.theme,
.description,
.reason {
  margin: 0;
  color: var(--color-text-soft);
}

.cancelled {
  margin: 0;
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-danger);
  border-radius: var(--radius-sm);
  color: var(--color-danger);
}

.quest-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
}

.entries,
.candidates {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.entry {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
}

.entry-title {
  color: var(--color-gold);
  font-weight: 600;
  text-decoration: none;
}

.removed,
.entry-author,
.entry-score,
.candidate-reason {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.dialog {
  width: min(460px, calc(100vw - var(--space-6)));
  padding: 0;
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.dialog-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
}

.dialog-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.dialog-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.close {
  min-width: var(--control-md);
  min-height: var(--control-md);
  border: 0;
  background: transparent;
  color: var(--color-text-muted);
  font-size: var(--text-2xl);
  cursor: pointer;
}

.candidate {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
}

.candidate-label {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  min-height: var(--control-md);
}

.status {
  margin: 0;
  color: var(--color-gold);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>
