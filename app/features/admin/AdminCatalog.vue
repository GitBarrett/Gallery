<script setup lang="ts">
// Catalogue of the administration (/admin/catalog): game versions — created, renamed EN/FR, ordered, archived, deleted
// while empty (US-54) — and the zones typed freely, merged into an existing zone or created (US-57.1).
import type { AdminGameVersionsResponse } from '~~/shared/contracts/catalog'
import { api, ApiError, errorMessageKey } from '~/services/api'

type Version = AdminGameVersionsResponse['versions'][number]

const { t } = useI18n()
const error = ref<string>()
const done = ref<string>()
const draft = reactive({ slug: '', nameEn: '', nameFr: '', position: 10 })
const edits = reactive<Record<string, Version>>({})
const zoneForms = reactive<Record<string, { target: string; slug: string; nameEn: string; nameFr: string }>>({})

// The visitor's cookies on the server-side call: without them, a preview answers with Cloudflare Access
const fetch = useRequestFetch()
const { data: versions, refresh: refreshVersions } = await useAsyncData('admin-versions', () =>
  api.adminGameVersions(fetch),
)
const { data: zones, refresh: refreshZones } = await useAsyncData('admin-custom-zones', () =>
  api.adminCustomZones(fetch),
)
watchEffect(() => {
  for (const v of versions.value?.versions ?? []) edits[v.slug] = { ...v }
  for (const z of zones.value?.zones ?? []) zoneForms[z.zoneCustom] ??= { target: '', slug: '', nameEn: '', nameFr: '' }
})

function messageOf(thrown: unknown) {
  const reason = thrown instanceof ApiError ? thrown.details?.reason : undefined
  return reason === 'has_photos' || reason === 'slug_taken' ? `adminCatalog.errors.${reason}` : errorMessageKey(thrown)
}

/** Runs an action, then shows its result or its error and reloads the lists. */
async function act(action: () => Promise<unknown>, message: string) {
  error.value = undefined
  done.value = undefined
  try {
    await action()
    done.value = t(message)
    await Promise.all([refreshVersions(), refreshZones()])
  } catch (thrown) {
    error.value = messageOf(thrown)
  }
}

const addVersion = () =>
  act(async () => {
    await api.adminCreateGameVersion({ ...draft, slug: draft.slug.trim() })
    Object.assign(draft, { slug: '', nameEn: '', nameFr: '' })
  }, 'adminCatalog.saved')
const saveVersion = (v: Version) =>
  act(
    () => api.adminUpdateGameVersion(v.slug, { nameEn: v.nameEn, nameFr: v.nameFr, position: v.position }),
    'adminCatalog.saved',
  )
const toggleArchive = (v: Version) =>
  act(() => api.adminUpdateGameVersion(v.slug, { archived: !v.archived }), 'adminCatalog.saved')
const deleteVersion = (v: Version) => act(() => api.adminDeleteGameVersion(v.slug), 'adminCatalog.deleted')
const merge = (zoneCustom: string) =>
  act(() => api.adminMergeZone({ zoneCustom, targetSlug: zoneForms[zoneCustom]!.target.trim() }), 'adminCatalog.merged')
const createZone = (zoneCustom: string) => {
  const { slug, nameEn, nameFr } = zoneForms[zoneCustom]!
  return act(
    () => api.adminCreateZone({ slug: slug.trim(), nameEn, nameFr, fromCustom: zoneCustom }),
    'adminCatalog.created',
  )
}
</script>

<template>
  <section class="catalog" aria-labelledby="catalog-title">
    <h1 id="catalog-title" class="title">{{ t('adminCatalog.title') }}</h1>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <p v-if="done" class="done" role="status">{{ done }}</p>

    <section class="block" aria-labelledby="versions-title">
      <h2 id="versions-title" class="subtitle">{{ t('adminCatalog.versionsTitle') }}</h2>
      <ul class="list">
        <li v-for="v in versions?.versions ?? []" :key="v.slug" class="row">
          <form v-if="edits[v.slug]" class="version" :aria-label="v.slug" @submit.prevent="saveVersion(edits[v.slug]!)">
            <span class="slug"
              >{{ v.slug }}<template v-if="v.archived"> · {{ t('adminCatalog.archived') }}</template></span
            >
            <UiInput v-model="edits[v.slug]!.nameEn" :label="t('adminCatalog.nameEn')" required maxlength="80" />
            <UiInput v-model="edits[v.slug]!.nameFr" :label="t('adminCatalog.nameFr')" required maxlength="80" />
            <label class="field">
              <span class="legend">{{ t('adminCatalog.position') }}</span>
              <input v-model.number="edits[v.slug]!.position" class="number" type="number" min="0" max="999" required />
            </label>
            <div class="actions">
              <UiButton type="submit" variant="secondary">{{ t('adminCatalog.save') }}</UiButton>
              <UiButton variant="secondary" @click="toggleArchive(v)">
                {{ v.archived ? t('adminCatalog.unarchive') : t('adminCatalog.archive') }}
              </UiButton>
              <UiButton variant="ghost" @click="deleteVersion(v)">{{ t('adminCatalog.delete') }}</UiButton>
            </div>
          </form>
        </li>
      </ul>
      <form class="version" :aria-label="t('adminCatalog.addVersion')" @submit.prevent="addVersion">
        <UiInput v-model="draft.slug" :label="t('adminCatalog.slug')" required maxlength="40" pattern="[a-z0-9-]+" />
        <UiInput v-model="draft.nameEn" :label="t('adminCatalog.nameEn')" required maxlength="80" />
        <UiInput v-model="draft.nameFr" :label="t('adminCatalog.nameFr')" required maxlength="80" />
        <label class="field">
          <span class="legend">{{ t('adminCatalog.position') }}</span>
          <input v-model.number="draft.position" class="number" type="number" min="0" max="999" required />
        </label>
        <UiButton type="submit">{{ t('adminCatalog.addVersion') }}</UiButton>
      </form>
    </section>

    <section class="block" aria-labelledby="zones-title">
      <h2 id="zones-title" class="subtitle">{{ t('adminCatalog.zonesTitle') }}</h2>
      <p v-if="!zones?.zones.length" class="empty">{{ t('adminCatalog.zonesEmpty') }}</p>
      <ul v-else class="list">
        <li v-for="z in zones.zones" :key="z.zoneCustom" class="row zone">
          <p class="typed">« {{ z.zoneCustom }} » · {{ t('adminCatalog.captures', { count: z.count }) }}</p>
          <form
            v-if="zoneForms[z.zoneCustom]"
            class="version"
            :aria-label="t('adminCatalog.merge')"
            @submit.prevent="merge(z.zoneCustom)"
          >
            <UiInput
              v-model="zoneForms[z.zoneCustom]!.target"
              :label="t('adminCatalog.mergeTarget')"
              required
              maxlength="80"
            />
            <UiButton type="submit" variant="secondary">{{ t('adminCatalog.merge') }}</UiButton>
          </form>
          <form
            v-if="zoneForms[z.zoneCustom]"
            class="version"
            :aria-label="t('adminCatalog.create')"
            @submit.prevent="createZone(z.zoneCustom)"
          >
            <UiInput
              v-model="zoneForms[z.zoneCustom]!.slug"
              :label="t('adminCatalog.zoneSlug')"
              required
              maxlength="80"
              pattern="[a-z0-9-]+"
            />
            <UiInput
              v-model="zoneForms[z.zoneCustom]!.nameEn"
              :label="t('adminCatalog.nameEn')"
              required
              maxlength="100"
            />
            <UiInput
              v-model="zoneForms[z.zoneCustom]!.nameFr"
              :label="t('adminCatalog.nameFr')"
              required
              maxlength="100"
            />
            <UiButton type="submit" variant="secondary">{{ t('adminCatalog.create') }}</UiButton>
          </form>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.catalog,
.block,
.list,
.zone {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.subtitle {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-lg);
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
}

.version,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: end;
}

.slug {
  flex-basis: 100%;
  font-weight: var(--weight-semibold);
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

.number {
  width: 6rem;
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: inherit;
  font: inherit;
}

.typed,
.empty,
.done {
  margin: 0;
  color: var(--color-text-soft);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>
