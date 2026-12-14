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
// Hero countdown, computed once per visit (the page does not tick: the ranking refreshes every 5 min)
const msLeft = Math.max(0, new Date(contest.value!.endsAt).getTime() - Date.now())
const daysLeft = Math.floor(msLeft / 86_400_000)
const hoursLeft = Math.floor((msLeft % 86_400_000) / 3_600_000)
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
      <nav :aria-label="t('contests.title')" class="crumbs">
        <NuxtLink :to="localePath('/')">{{ t('contests.homeCrumb') }}</NuxtLink> /<NuxtLink
          :to="localePath('/contests')"
          >{{ t('contests.title') }}</NuxtLink
        >
        / <span>{{ title }}</span>
      </nav>
      <div class="title-row">
        <span class="badge">{{ contest.status === 'cancelled' ? t('contests.cancelledBadge') : contest.status }}</span>
        <span class="theme">{{ contest.theme }}</span>
      </div>
      <h1 id="contest-title" class="title">{{ title }}</h1>
      <p class="description">{{ description }}</p>

      <dl v-if="contest.status === 'open'" class="stats">
        <div class="stat">
          <dt>{{ t('contests.daysLeft') }}</dt>
          <dd class="stat-value">{{ daysLeft }}</dd>
        </div>
        <div class="stat">
          <dt>{{ t('contests.hoursLeft') }}</dt>
          <dd class="stat-value">{{ hoursLeft }}</dd>
        </div>
        <div class="stat">
          <dt>{{ t('contests.entriesLabel') }}</dt>
          <dd class="stat-value">{{ contest.entriesCount }}</dd>
        </div>
      </dl>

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

    <section
      v-if="contest.status !== 'cancelled' && entries?.items.length"
      class="ranking"
      aria-labelledby="ranking-title"
    >
      <div class="ranking-head">
        <h2 id="ranking-title" class="section-title">{{ t('contests.ranking') }}</h2>
        <span class="live">{{ t('contests.liveRanking') }}</span>
      </div>
      <ul class="entries">
        <li v-for="entry in entries.items" :key="entry.id" class="rank-card">
          <span
            v-if="entry.rank"
            class="rank"
            :class="entry.rank <= 3 ? `medal-${entry.rank}` : ''"
            :aria-label="t('contests.rank', { rank: entry.rank })"
            >{{ entry.rank }}</span
          >
          <NuxtLink
            v-if="entry.photoId && !entry.photoRemoved"
            :to="localePath(`/p/${entry.photoId}`)"
            class="card-link"
          >
            <UiWowImage :photo-id="entry.photoId" :alt="entry.title ?? ''" :width="16" :height="9" class="thumb" />
            <span class="entry-title">{{ entry.title }}</span>
          </NuxtLink>
          <span v-else class="removed">{{ t('contests.captureRemoved') }}</span>
          <span class="entry-meta">
            <span class="entry-author">{{ entry.author.username }}</span>
            <span v-if="entry.score !== null" class="score">♥ {{ entry.score }}</span>
          </span>
        </li>
      </ul>
    </section>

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

.candidates {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.entries {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.crumbs {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: 0;
}

.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 80px;
  padding: var(--space-2) var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}

.stat dt {
  color: var(--color-text-muted);
  font-size: var(--text-xs);
  text-transform: uppercase;
}

.stat-value {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.ranking-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-2);
}

.section-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.live {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.rank-card {
  position: relative;
  display: flex;
  flex-direction: column;
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  overflow: hidden;
}

.card-link {
  display: flex;
  flex-direction: column;
  color: inherit;
  text-decoration: none;
}

.thumb {
  border-radius: 0;
}

.rank {
  position: absolute;
  top: var(--space-2);
  left: var(--space-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--control-md);
  min-height: var(--control-md);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  font-family: var(--font-display);
  font-weight: 700;
}

.medal-1 .rank {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.entry-title {
  padding: var(--space-2) var(--space-3) 0;
  color: var(--color-accent);
  font-weight: 600;
}

.entry-meta {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3) var(--space-3);
}

.removed,
.entry-author,
.score,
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
