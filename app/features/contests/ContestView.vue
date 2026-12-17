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

const busy = ref(false)
const error = ref<string>()
const statusMsg = ref<string>()

const title = computed(() => (locale.value === 'fr' ? contest.value!.titleFr : contest.value!.titleEn))
const description = computed(() =>
  locale.value === 'fr' ? contest.value!.descriptionFr : contest.value!.descriptionEn,
)
const memberReason = computed(() => eligibility?.data.value?.memberReason ?? null)
const canParticipate = computed(
  () => contest.value?.status === 'open' && Boolean(me.value) && (eligibility?.data.value?.memberEligible ?? false),
)
const hasActiveEntry = computed(() => eligibility?.data.value?.hasActiveEntry ?? false)
const uploadTo = computed(() => `${localePath('/upload')}?contest=${encodeURIComponent(props.slug)}`)
// A visitor signs in, then comes back to this contest (the sign-in page reads ?redirect=, as the verify-email page)
const signinTo = computed(
  () => `${localePath('/signin')}?redirect=${encodeURIComponent(localePath(`/contests/${props.slug}`))}`,
)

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
          <UiButton v-if="canParticipate" :to="uploadTo">{{ t('contests.acceptQuest') }}</UiButton>
          <UiButton v-else disabled>{{ t('contests.acceptQuest') }}</UiButton>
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
        <NuxtLink
          v-if="entry.photoId && !entry.photoRemoved"
          :to="localePath(`/p/${entry.photoId}`)"
          class="entry-thumb"
        >
          <UiWowImage
            :photo-id="entry.photoId"
            :alt="entry.title ?? ''"
            :width="800"
            :height="450"
            sizes="(width >= 768px) 320px, 100vw"
            class="thumb-img"
          />
          <span v-if="entry.rank" class="rank">#{{ entry.rank }}</span>
        </NuxtLink>
        <div v-else class="entry-thumb removed-box">
          <span v-if="entry.rank" class="rank">#{{ entry.rank }}</span>
          <span class="removed">{{ t('contests.captureRemoved') }}</span>
        </div>
        <div class="entry-body">
          <NuxtLink
            v-if="entry.photoId && !entry.photoRemoved"
            :to="localePath(`/p/${entry.photoId}`)"
            class="entry-title"
          >
            {{ entry.title }}
          </NuxtLink>
          <span v-else class="removed">{{ t('contests.captureRemoved') }}</span>
          <div class="entry-meta">
            <NuxtLink :to="localePath(`/u/${entry.author.username}`)" class="entry-author">
              {{ entry.author.username }}
            </NuxtLink>
            <time class="entry-date" :datetime="entry.submittedAt">{{ entry.submittedAt.slice(0, 10) }}</time>
            <span v-if="entry.score !== null" class="entry-score">♥ {{ entry.score }}</span>
          </div>
        </div>
      </li>
    </ul>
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

.entries {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

.entry {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.entry-thumb {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--color-surface);
}

.thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.removed-box {
  display: grid;
  place-items: center;
  padding: var(--space-4);
}

.rank {
  position: absolute;
  top: var(--space-2);
  left: var(--space-2);
  padding: var(--space-1) var(--space-2);
  border: var(--border-width) solid var(--color-gold);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-gold);
  font-family: var(--font-display);
  font-size: var(--text-xs);
  font-weight: var(--weight-semibold);
}

.entry-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
}

.entry-title {
  color: var(--color-gold);
  font-family: var(--font-display);
  font-weight: var(--weight-semibold);
  text-decoration: none;
}

.entry-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
  justify-content: space-between;
  font-size: var(--text-sm);
}

.removed,
.entry-author,
.entry-date,
.entry-score {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  text-decoration: none;
}

.entry-title:hover,
.entry-author:hover {
  text-decoration: underline;
}

.entry-score {
  color: var(--color-gold);
  font-weight: var(--weight-semibold);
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
