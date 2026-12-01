<script setup lang="ts">
// Admin site settings (/admin/settings, US-56.1, US-56.2): view and update settings & feature flags (reauth required).
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
// The visitor's cookies on the server-side call: without them, a preview answers with Cloudflare Access
const fetch = useRequestFetch()
const { data, refresh } = await useAsyncData('admin-settings', () => api.adminSettings(fetch))
const drafts = reactive<Record<string, string>>({})
const error = ref<string>()
const saved = ref(false)

watchEffect(() => {
  for (const [k, v] of Object.entries(data.value?.settings ?? {})) {
    if (!(k in drafts)) drafts[k] = JSON.stringify(v)
  }
})

async function save(key: string) {
  error.value = undefined
  saved.value = false
  try {
    const value = JSON.parse(drafts[key] ?? 'null') as unknown
    await api.adminUpdateSetting({ key, value })
    saved.value = true
    await refresh()
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  }
}
</script>

<template>
  <section class="settings" aria-labelledby="admin-settings-title">
    <h1 id="admin-settings-title" class="title">{{ t('adminSettings.title') }}</h1>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <p v-if="saved" class="status" role="status">{{ t('adminSettings.saved') }}</p>
    <ul class="list">
      <li v-for="(_, key) in data?.settings ?? {}" :key="key" class="row">
        <UiInput v-model="drafts[String(key)]" :label="String(key)" />
        <UiButton variant="secondary" @click="save(String(key))">{{ t('adminSettings.save') }}</UiButton>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.settings,
.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: flex-end;
}

.status {
  margin: 0;
  color: var(--color-text-soft);
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
