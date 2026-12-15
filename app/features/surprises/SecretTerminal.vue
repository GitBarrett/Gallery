<script setup lang="ts">
// Bottom terminal drawer for submitting secret quest answers and viewing Hall of Seekers (US-81.1, US-81.4, US-81.5).
import type { HallOfSeekersResponse } from '~~/shared/contracts/secrets'
import { checkNewlyEarnedAchievements } from '~/features/achievements/useAchievementBanner'
import { api, ApiError, errorMessageKey } from '~/services/api'
import { splitQuestText } from './questText'
import { useActiveSecret } from './useActiveSecret'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t, locale } = useI18n()
const { me } = await useMe()
const flags = useFeatureFlags()
const answer = ref('')
const busy = ref(false)
const log = ref<{ kind: 'clue' | 'error' | 'info'; text: string }[]>([])
const signInPrompt = ref(false)
const completed = ref(false)
const showHall = ref(false)
const hall = ref<HallOfSeekersResponse | null>(null)
const inputEl = ref<HTMLInputElement | null>(null)
// The active quest gives the slug, the title and the intro shown on opening (US-81.1, US-81.8)
const quest = useActiveSecret()
const slug = computed(() => quest.value?.slug ?? '')
const questTitle = computed(() => (locale.value === 'fr' ? quest.value?.titleFr : quest.value?.titleEn) ?? '')
const intro = computed(() =>
  splitQuestText((locale.value === 'fr' ? quest.value?.introFr : quest.value?.introEn) ?? ''),
)

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return
    await nextTick()
    inputEl.value?.focus()
  },
)

// No active quest answers 404: the terminal says so rather than the generic « does not exist » text (US-81.1)
function terminalError(thrown: unknown): string {
  const key = errorMessageKey(thrown)
  return key === 'errors.NOT_FOUND' ? t('secrets.noActive') : t(key)
}

// The rate limit, read from retry-after (US-81.3): « The ether needs rest… »
function failureText(thrown: unknown): string {
  if (thrown instanceof ApiError && thrown.code === 'RATE_LIMITED') {
    const seconds = thrown.details?.retryAfterSeconds ?? 60
    return t('secrets.rateLimited', { minutes: Math.max(1, Math.ceil(seconds / 60)) })
  }
  return terminalError(thrown)
}

async function submit() {
  const value = answer.value.trim()
  if (!value || busy.value) return
  if (!slug.value) {
    log.value.push({ kind: 'error', text: t('secrets.noActive') })
    answer.value = ''
    return
  }
  busy.value = true
  try {
    const res = await api.attemptSecret(slug.value, { answer: value })
    answer.value = ''
    if (!res.ok) {
      log.value.push({ kind: 'error', text: t('secrets.wrong') })
      return
    }
    const clue = locale.value === 'fr' ? res.clueFr : res.clueEn
    log.value.push({ kind: 'clue', text: clue })
    signInPrompt.value = res.signInToKeepProgress
    if (res.completed) {
      completed.value = true
      void checkNewlyEarnedAchievements(me.value?.id, Boolean(flags.value.achievements))
    }
  } catch (thrown) {
    log.value.push({ kind: 'error', text: failureText(thrown) })
  } finally {
    busy.value = false
  }
}

async function toggleHall() {
  showHall.value = !showHall.value
  if (!showHall.value || !slug.value) return
  try {
    hall.value = await api.secretHall(slug.value)
  } catch (thrown) {
    log.value.push({ kind: 'error', text: terminalError(thrown) })
  }
}

async function withdraw() {
  if (busy.value) return
  busy.value = true
  try {
    await api.withdrawSecretHall(slug.value)
    if (hall.value && me.value) {
      hall.value = { ...hall.value, seekers: hall.value.seekers.filter((s) => s.username !== me.value?.username) }
    }
    log.value.push({ kind: 'info', text: t('secrets.withdrawn') })
  } catch (thrown) {
    log.value.push({ kind: 'error', text: terminalError(thrown) })
  } finally {
    busy.value = false
  }
}

const canWithdraw = computed(() =>
  Boolean(me.value && hall.value?.seekers.some((s) => s.username === me.value?.username)),
)
</script>

<template>
  <section
    v-if="props.open"
    class="terminal"
    role="dialog"
    aria-modal="false"
    :aria-label="t('secrets.terminalTitle')"
    @keydown.esc="emit('close')"
  >
    <header class="head">
      <span class="title">{{ t('secrets.terminalTitle') }}</span>
      <div class="head-actions">
        <button type="button" class="link-btn" @click="toggleHall">{{ t('secrets.hallToggle') }}</button>
        <button type="button" class="link-btn" :aria-label="t('secrets.close')" @click="emit('close')">×</button>
      </div>
    </header>

    <div v-if="quest" class="intro">
      <p class="intro-title">» {{ questTitle }}</p>
      <p class="intro-text">
        <template v-for="(part, i) in intro" :key="i"
          ><UiQuestWord v-if="part.quest">{{ part.text }}</UiQuestWord
          ><template v-else>{{ part.text }}</template></template
        >
      </p>
    </div>
    <p v-else class="line info">{{ t('secrets.noActive') }}</p>

    <div v-if="log.length > 0" class="output" aria-live="polite">
      <p v-for="(entry, i) in log" :key="i" :class="['line', entry.kind]">{{ entry.text }}</p>
      <p v-if="signInPrompt" class="line info">{{ t('secrets.signInPrompt') }}</p>
      <p v-if="completed" class="line win">{{ t('secrets.completed') }}</p>
    </div>

    <div v-if="showHall" class="hall">
      <p class="hall-title">{{ t('secrets.hallTitle') }}</p>
      <p v-if="!hall || hall.seekers.length === 0" class="hall-empty">{{ t('secrets.hallEmpty') }}</p>
      <ol v-else class="hall-list">
        <li v-for="seeker in hall.seekers" :key="seeker.username" class="hall-row">
          <span>{{ seeker.username }}</span>
          <time :datetime="seeker.completedAt">{{ seeker.completedAt.slice(0, 10) }}</time>
        </li>
      </ol>
      <button v-if="canWithdraw" type="button" class="link-btn withdraw" :disabled="busy" @click="withdraw">
        {{ t('secrets.withdraw') }}
      </button>
    </div>

    <form class="prompt-form" @submit.prevent="submit">
      <span class="prompt-glyph" aria-hidden="true">&gt;</span>
      <input
        ref="inputEl"
        v-model="answer"
        type="text"
        class="prompt-input"
        :placeholder="t('secrets.promptPlaceholder')"
        :disabled="busy"
      />
      <UiButton type="submit" :disabled="busy">{{ t('secrets.submit') }}</UiButton>
    </form>
  </section>
</template>

<style scoped>
.terminal {
  position: fixed;
  right: var(--space-4);
  bottom: var(--space-4);
  left: var(--space-4);
  z-index: var(--z-modal);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  max-width: 44rem;
  margin: 0 auto;
  padding: var(--space-3) var(--space-4);
  border: var(--border-width) solid var(--color-gold);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  font-family: var(--font-mono, monospace);
  font-size: var(--text-sm);
  box-shadow: var(--shadow-lg);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.title {
  color: var(--color-gold);
  font-weight: var(--weight-semibold);
}

.head-actions {
  display: flex;
  gap: var(--space-3);
  align-items: center;
}

.link-btn {
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  cursor: pointer;
}

.link-btn:hover {
  color: var(--color-text);
  text-decoration: underline;
}

.output {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  max-height: 10rem;
  overflow-y: auto;
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}

.intro {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.intro-title {
  margin: 0;
  color: var(--color-gold);
  font-weight: var(--weight-semibold);
}

.intro-text {
  margin: 0;
  color: var(--color-text);
  line-height: 1.6;
}

.line {
  margin: 0;
}

.line.clue {
  color: var(--color-text);
}

.line.error {
  color: var(--color-danger);
}

.line.info {
  color: var(--color-text-muted);
}

.line.win {
  color: var(--color-gold);
  font-weight: var(--weight-semibold);
}

.hall {
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}

.hall-title {
  margin: 0 0 var(--space-1);
  color: var(--color-gold);
}

.hall-empty {
  margin: 0;
  color: var(--color-text-muted);
}

.hall-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding-left: var(--space-4);
}

.hall-row {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
}

.withdraw {
  margin-top: var(--space-2);
}

.prompt-form {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}

.prompt-glyph {
  color: var(--color-gold);
  font-weight: var(--weight-semibold);
}

.prompt-input {
  flex: 1;
  min-width: 0;
  padding: var(--space-1-5) var(--space-2);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
}
</style>
