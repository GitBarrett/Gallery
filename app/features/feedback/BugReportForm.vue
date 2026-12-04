<script setup lang="ts">
// Bug report form (BugReport mockup, US-60): category restricted to cant_sign_in for visitors/unverified,
// 20-5000 char description, optional <= 5 MB image, honeypot + elapsed time, Turnstile, hourly quota,
// and US-60.8 disabled state when 3 reports were marked spam.
import { isCaptureType } from '~~/shared/domain/capture-file'
import {
  allowedCategoriesFor,
  BUG_REPORT_MAX_CHARS,
  BUG_REPORT_MAX_SCREENSHOT_BYTES,
  BUG_REPORT_MIN_CHARS,
  validateBugReportBody,
  type BugReportCategory,
} from '~~/shared/domain/feedback'
import type { BugReportStatusResponse } from '~~/shared/contracts/feedback'
import TurnstileCheck from '~/features/auth/TurnstileCheck.vue'
import { api, ApiError, errorMessageKey } from '~/services/api'

const props = defineProps<{ inModal?: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const localePath = useLocalePath()
const { me } = await useMe()
const track = useAnalytics()

const id = useId()
const turnstile = ref<InstanceType<typeof TurnstileCheck>>()
const openedAt = ref(Date.now())

const status = ref<BugReportStatusResponse | null>(null)
const blockedOverride = ref(false)
const rateLimitedMinutes = ref<number | null>(null)
const sentReference = ref<string | null>(null)

const allowedCategories = computed<readonly BugReportCategory[]>(() =>
  status.value
    ? status.value.allowedCategories
    : allowedCategoriesFor(me.value ? { emailVerified: me.value.emailVerified } : null),
)

const category = ref<BugReportCategory>(allowedCategories.value[0] ?? 'cant_sign_in')
const body = ref('')
const honeypot = ref('')
const turnstileToken = ref('')
const screenshot = ref<File | null>(null)
const screenshotError = ref<string>()
const bodyError = ref<string>()
const turnstileError = ref<string>()
const formError = ref<string>()
const sending = ref(false)

watch(
  allowedCategories,
  (list) => {
    if (!list.includes(category.value)) category.value = list[0] ?? 'cant_sign_in'
  },
  { immediate: true },
)

const charCount = computed(() => [...body.value.trim()].length)
const bodyReady = computed(() => charCount.value >= BUG_REPORT_MIN_CHARS && charCount.value <= BUG_REPORT_MAX_CHARS)
const bodyHint = computed(() => {
  if (charCount.value === 0) return t('feedback.descriptionHintEmpty', { min: BUG_REPORT_MIN_CHARS })
  if (charCount.value < BUG_REPORT_MIN_CHARS) {
    return t('feedback.descriptionHintMore', { count: BUG_REPORT_MIN_CHARS - charCount.value })
  }
  return t('feedback.descriptionHintOk')
})

const isBlocked = computed(() => blockedOverride.value || Boolean(status.value?.blocked))
const isRateLimited = computed(
  () => rateLimitedMinutes.value !== null || (status.value !== null && status.value.remainingHour === 0),
)
const waitMinutes = computed(() => {
  if (rateLimitedMinutes.value !== null) return rateLimitedMinutes.value
  return Math.max(1, Math.ceil((status.value?.retryAfterSeconds ?? 60) / 60))
})

const canSubmit = computed(() => bodyReady.value && Boolean(turnstileToken.value) && !sending.value)

async function refreshStatus() {
  openedAt.value = Date.now()
  status.value = await api.bugReportStatus().catch(() => null)
}

onMounted(refreshStatus)
watch(
  () => [me.value?.id, me.value?.emailVerified],
  () => {
    void refreshStatus()
  },
)

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  screenshotError.value = undefined
  if (!file) return
  if (!isCaptureType(file.type)) {
    screenshot.value = null
    screenshotError.value = t('feedback.errors.screenshot.unsupported_type')
    return
  }
  if (file.size === 0) {
    screenshot.value = null
    screenshotError.value = t('feedback.errors.screenshot.empty')
    return
  }
  if (file.size > BUG_REPORT_MAX_SCREENSHOT_BYTES) {
    screenshot.value = null
    screenshotError.value = t('feedback.errors.screenshot.too_large')
    return
  }
  screenshot.value = file
}

function clearScreenshot() {
  screenshot.value = null
  screenshotError.value = undefined
}

function handleApiError(thrown: unknown) {
  if (!(thrown instanceof ApiError)) {
    formError.value = t('errors.INTERNAL')
    return
  }
  const { code, details } = thrown
  if (code === 'RATE_LIMITED') {
    rateLimitedMinutes.value = Math.max(1, Math.ceil((details?.retryAfterSeconds ?? 60) / 60))
    return
  }
  if (code === 'FORBIDDEN' && details?.reason === 'bug_report_disabled') {
    blockedOverride.value = true
    return
  }
  if (code === 'PAYLOAD_TOO_LARGE') {
    screenshotError.value = t('feedback.errors.screenshot.too_large')
    return
  }
  if (code === 'VALIDATION_FAILED' && details?.field && details?.reason) {
    if (details.field === 'body') bodyError.value = t(`feedback.errors.body.${details.reason}`)
    else if (details.field === 'screenshot') screenshotError.value = t(`feedback.errors.screenshot.${details.reason}`)
    else if (details.field === 'turnstileToken') turnstileError.value = t('auth.errors.turnstileToken.failed')
    else formError.value = t(errorMessageKey(thrown))
    return
  }
  formError.value = t(errorMessageKey(thrown))
}

async function submit() {
  bodyError.value = undefined
  turnstileError.value = undefined
  formError.value = undefined

  const checked = validateBugReportBody(body.value)
  if (!checked.ok) {
    bodyError.value = t(`feedback.errors.body.${checked.error}`)
    return
  }
  if (!turnstileToken.value || sending.value) return

  sending.value = true
  try {
    const formData = new FormData()
    formData.set('category', category.value)
    formData.set('body', checked.value)
    formData.set('turnstileToken', turnstileToken.value)
    formData.set('honeypot', honeypot.value)
    formData.set('elapsedMs', String(Math.max(0, Date.now() - openedAt.value)))
    if (typeof window !== 'undefined') formData.set('pageUrl', window.location.href)
    if (screenshot.value) formData.set('screenshot', screenshot.value)

    const result = await api.submitBugReport(formData)
    sentReference.value = result.reference
    track('bug_reported', { category: category.value })
    body.value = ''
    screenshot.value = null
  } catch (thrown) {
    handleApiError(thrown)
  } finally {
    sending.value = false
    turnstile.value?.reset()
  }
}
</script>

<template>
  <div class="feedback">
    <div v-if="isBlocked" class="alert-box" role="alert">
      <p class="alert-title">{{ t('feedback.blockedTitle') }}</p>
      <p class="alert-text">{{ t('feedback.blockedText') }}</p>
      <UiButton v-if="props.inModal" variant="secondary" @click="emit('close')">{{ t('feedback.close') }}</UiButton>
      <UiButton v-else variant="secondary" :to="localePath('/')">{{ t('feedback.backToGallery') }}</UiButton>
    </div>

    <div v-else-if="isRateLimited" class="alert-box" role="alert">
      <p class="alert-title">
        {{ t('feedback.rateLimitedTitle', { limit: status?.hourlyLimit ?? 3 }) }}
      </p>
      <p class="alert-text">{{ t('feedback.rateLimitedText', { minutes: waitMinutes }) }}</p>
    </div>

    <div v-else-if="sentReference" class="sent" role="status">
      <p class="sent-title">{{ t('feedback.sentTitle') }}</p>
      <p class="sent-text">
        {{ t('feedback.sentText', { reference: sentReference }) }}
      </p>
      <UiButton v-if="props.inModal" variant="secondary" @click="emit('close')">
        {{ t('feedback.close') }}
      </UiButton>
      <UiButton v-else variant="secondary" :to="localePath('/')">
        {{ t('feedback.backToGallery') }}
      </UiButton>
    </div>

    <form v-else class="form" novalidate @submit.prevent="submit">
      <div class="field">
        <label :for="`${id}-category`" class="label">
          {{ t('feedback.categoryLabel') }}<span class="required" aria-hidden="true"> *</span>
        </label>
        <select :id="`${id}-category`" v-model="category" required class="select">
          <option v-for="cat in allowedCategories" :key="cat" :value="cat">
            {{ t(`feedback.categories.${cat}`) }}
          </option>
        </select>
        <p v-if="!me?.emailVerified" class="hint">{{ t('feedback.visitorHint') }}</p>
      </div>

      <div class="field">
        <UiInput
          v-model="body"
          multiline
          rows="5"
          minlength="20"
          maxlength="5000"
          required
          :label="t('feedback.descriptionLabel')"
          :placeholder="t('feedback.descriptionPlaceholder')"
          :error="bodyError"
        />
        <div class="counter-row">
          <span class="hint" :class="{ ok: bodyReady, warn: charCount > 0 && !bodyReady }">{{ bodyHint }}</span>
          <span class="counter">{{ charCount }} / {{ BUG_REPORT_MAX_CHARS }}</span>
        </div>
      </div>

      <div class="field">
        <span class="label">
          {{ t('feedback.screenshotLabel') }}
          <span class="optional">{{ t('feedback.screenshotOptional') }}</span>
        </span>
        <div class="file-row">
          <label class="file-label">
            <span class="file-button">{{ t('feedback.screenshotChoose') }}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" class="file-input" @change="onFileChange" />
          </label>
          <span v-if="screenshot" class="file-name">{{ screenshot.name }}</span>
          <UiButton v-if="screenshot" type="button" variant="ghost" @click="clearScreenshot">
            {{ t('feedback.screenshotRemove') }}
          </UiButton>
        </div>
        <p v-if="screenshotError" class="error" role="alert">{{ screenshotError }}</p>
      </div>

      <div aria-hidden="true" class="honeypot">
        <label :for="`${id}-hp`">{{ t('feedback.honeypotLabel') }}</label>
        <input
          :id="`${id}-hp`"
          v-model="honeypot"
          type="text"
          tabindex="-1"
          autocomplete="off"
          class="honeypot-input"
        />
      </div>

      <details class="details">
        <summary class="summary">{{ t('feedback.autoSentSummary') }}</summary>
        <p class="details-text">{{ t('feedback.autoSentBody') }}</p>
      </details>

      <TurnstileCheck ref="turnstile" v-model="turnstileToken" action="bug_report" />
      <p v-if="turnstileError" class="error" role="alert">{{ turnstileError }}</p>
      <p v-if="formError" class="error" role="alert">{{ formError }}</p>

      <div class="footer-row">
        <span v-if="status" class="quota">
          {{ t('feedback.quota', { remaining: status.remainingHour, limit: status.hourlyLimit }) }}
        </span>
        <UiButton type="submit" size="lg" :disabled="!canSubmit">
          {{ t('feedback.submit') }}
        </UiButton>
      </div>
    </form>
  </div>
</template>

<style scoped>
.feedback,
.form,
.field,
.sent {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.field {
  gap: var(--space-1-5);
}

.label {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}

.required {
  color: var(--color-accent);
}

.optional {
  color: var(--color-text-muted);
  font-weight: var(--weight-regular);
}

.select {
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  padding-inline-end: var(--space-5); /* the native arrow as far from the edge as the text */
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.counter-row,
.file-row,
.footer-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
  justify-content: space-between;
}

.file-row {
  justify-content: flex-start;
}

.hint,
.counter,
.quota {
  margin: 0;
  color: var(--color-text-faint);
  font-size: var(--text-xs);
}

.ok {
  color: var(--color-success);
}

.warn {
  color: var(--color-accent);
}

.file-label {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
}

.file-button {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
  padding: 0 var(--space-4);
  border: var(--border-width) dashed var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-soft);
  cursor: pointer;
}

.file-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.file-label:focus-within .file-button {
  box-shadow: var(--focus-ring);
}

.file-name {
  color: var(--color-text-soft);
  font-size: var(--text-sm);
}

.honeypot {
  position: fixed;
  left: -9999px;
  width: var(--control-md);
  height: var(--control-md);
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.honeypot-input {
  width: 100%;
  height: 100%;
}

.details {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.summary {
  display: flex;
  align-items: center;
  min-height: var(--control-md);
  cursor: pointer;
}

.details-text {
  margin: var(--space-1-5) 0 0;
}

.sent-title {
  margin: 0;
  color: var(--color-accent);
  font-weight: var(--weight-semibold);
}

.sent-text,
.alert-text {
  margin: 0;
  color: var(--color-text-soft);
}

.alert-box {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-danger);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.alert-title,
.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}

.alert-title {
  font-weight: var(--weight-semibold);
}
</style>
