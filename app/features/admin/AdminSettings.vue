<script setup lang="ts">
// Admin site settings (/admin/settings, US-56.1, US-56.2): toggle switches for feature flags and clean cards for config.
// A refusal for want of a recent reauthentication opens the dialog, then the change runs again (US-55.4).
import ReauthDialog from '~/features/auth/ReauthDialog.vue'
import { api, ApiError, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const fetch = useRequestFetch()
const { data, refresh } = await useAsyncData('admin-settings', () => api.adminSettings(fetch))
const drafts = reactive<Record<string, string>>({})
const error = ref<string>()
const saved = ref(false)
const busyKey = ref<string>()
const reauthOpen = ref(false)
let pending: (() => Promise<void>) | undefined

// Readable names and hints for the configuration cards; keys stay internal.
const GENERAL_TEXT: Record<string, { label: string; hint: string }> = {
  'quality.thresholds': {
    label: 'adminSettings.labels.qualityThresholds',
    hint: 'adminSettings.hints.qualityThresholds',
  },
  'moderation.scores': { label: 'adminSettings.labels.moderationScores', hint: 'adminSettings.hints.moderationScores' },
  'moderation.reportsToHide': {
    label: 'adminSettings.labels.reportsToHide',
    hint: 'adminSettings.hints.reportsToHide',
  },
  'display.minVisibleCount': {
    label: 'adminSettings.labels.minVisibleCount',
    hint: 'adminSettings.hints.minVisibleCount',
  },
  'display.captureOfWeekMinLikes': {
    label: 'adminSettings.labels.captureOfWeekMinLikes',
    hint: 'adminSettings.hints.captureOfWeekMinLikes',
  },
  'home.hero': { label: 'adminSettings.labels.homeHero', hint: 'adminSettings.hints.homeHero' },
  'home.editorsPick': { label: 'adminSettings.labels.editorsPick', hint: 'adminSettings.hints.editorsPick' },
}

watchEffect(() => {
  for (const [k, v] of Object.entries(data.value?.settings ?? {})) {
    if (!(k in drafts)) drafts[k] = JSON.stringify(v)
  }
})

const featureEntries = computed(() =>
  Object.entries(data.value?.settings ?? {}).filter(([k, v]) => k.startsWith('features.') && typeof v === 'boolean'),
)

const generalEntries = computed(() =>
  Object.entries(data.value?.settings ?? {}).filter(([k, v]) => !(k.startsWith('features.') && typeof v === 'boolean')),
)

function flagLabel(key: string): string {
  const raw = key.replace(/^features\./, '')
  return raw.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
}

/** Runs the change; without a recent reauthentication, asks for it and runs the change again once done. */
async function sensitive(action: () => Promise<void>) {
  error.value = undefined
  saved.value = false
  try {
    await action()
  } catch (thrown) {
    if (thrown instanceof ApiError && thrown.details?.reason === 'reauth_required') {
      pending = action
      reauthOpen.value = true
    } else error.value = errorMessageKey(thrown)
  }
}

async function reauthenticated() {
  const action = pending
  pending = undefined
  if (action) await sensitive(action)
}

async function toggleFlag(key: string, current: boolean) {
  if (busyKey.value) return
  busyKey.value = key
  await sensitive(async () => {
    await api.adminUpdateSetting({ key, value: !current })
    drafts[key] = JSON.stringify(!current)
    saved.value = true
    await Promise.all([refresh(), refreshNuxtData('settings-public')])
  })
  busyKey.value = undefined
}

async function save(key: string) {
  if (busyKey.value) return
  busyKey.value = key
  await sensitive(async () => {
    const value = JSON.parse(drafts[key] ?? 'null') as unknown
    await api.adminUpdateSetting({ key, value })
    saved.value = true
    await Promise.all([refresh(), refreshNuxtData('settings-public')])
  })
  busyKey.value = undefined
}
</script>

<template>
  <section class="settings" aria-labelledby="admin-settings-title">
    <div class="head">
      <h1 id="admin-settings-title" class="title">{{ t('adminSettings.title') }}</h1>
      <p v-if="saved" class="status" role="status">{{ t('adminSettings.saved') }}</p>
    </div>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

    <div class="section">
      <h2 class="section-title">{{ t('adminSettings.featuresTitle') }}</h2>
      <ul class="flags-grid">
        <li v-for="[key, val] in featureEntries" :key="key" class="flag-card">
          <span class="flag-name">{{ flagLabel(String(key)) }}</span>
          <button
            type="button"
            role="switch"
            :aria-checked="Boolean(val)"
            :aria-label="String(key)"
            :class="['switch', { on: Boolean(val) }]"
            :disabled="busyKey === String(key)"
            @click="toggleFlag(String(key), Boolean(val))"
          >
            <span class="thumb" aria-hidden="true"></span>
          </button>
        </li>
      </ul>
    </div>

    <div class="section">
      <h2 class="section-title">{{ t('adminSettings.generalTitle') }}</h2>
      <ul class="general-grid">
        <li v-for="[key] in generalEntries" :key="key" class="general-card">
          <p v-if="GENERAL_TEXT[String(key)]" class="general-hint">{{ t(GENERAL_TEXT[String(key)]!.hint) }}</p>
          <div class="general-row">
            <UiInput
              v-model="drafts[String(key)]"
              :label="GENERAL_TEXT[String(key)] ? t(GENERAL_TEXT[String(key)]!.label) : String(key)"
              class="general-input"
            />
            <UiButton variant="secondary" :disabled="busyKey === String(key)" @click="save(String(key))">
              {{ t('adminSettings.save') }}
            </UiButton>
          </div>
        </li>
      </ul>
    </div>
    <ReauthDialog v-model:open="reauthOpen" @done="reauthenticated" />
  </section>
</template>

<style scoped>
.settings {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: baseline;
  justify-content: space-between;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.section-title {
  margin: 0;
  color: var(--color-gold);
  font-family: var(--font-display);
  font-size: var(--text-lg);
}

.flags-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.flag-card {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3) var(--space-4);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.flag-name {
  min-width: 0;
  font-weight: var(--weight-semibold);
}

.switch {
  position: relative;
  flex-shrink: 0;
  width: 3rem;
  height: 1.625rem;
  padding: 0;
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease;
}

.switch.on {
  border-color: var(--color-gold);
  background: var(--color-gold);
}

.thumb {
  position: absolute;
  top: 0.125rem;
  left: 0.125rem;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: var(--radius-full);
  background: var(--color-text);
  transition: transform 0.2s ease;
}

.switch.on .thumb {
  background: var(--color-surface);
  transform: translateX(1.375rem);
}

.general-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.general-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.general-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.general-row {
  display: flex;
  gap: var(--space-2);
  align-items: flex-end;
}

.general-input {
  flex: 1;
  min-width: 0;
}

.status {
  margin: 0;
  color: var(--color-gold);
  font-size: var(--text-sm);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
