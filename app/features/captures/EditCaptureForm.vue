<script setup lang="ts">
// Edit of one's capture (US-12.1, US-13.1), no mockup: the fields of the upload form, filled with the capture's
// details; saving sends them all (an emptied field is cleared). No new image moderation: the status stays.
import type { MyPhotoResponse, UpdatePhotoBody } from '~~/shared/contracts/photos'
import { api, ApiError, errorMessageKey } from '~/services/api'
import FocalPicker from '~/features/upload/FocalPicker.vue'
import GraphicsField from '~/features/upload/GraphicsField.vue'
import TagsField from '~/features/upload/TagsField.vue'
import ZoneField from '~/features/upload/ZoneField.vue'
import { useZoneSuggestions } from '~/features/upload/useZoneSuggestions'

const props = defineProps<{ photoId: string }>()
const { t } = useI18n()
const localePath = useLocalePath()
const capture = ref<MyPhotoResponse>()
const form = reactive({
  title: '',
  zone: '',
  inGameTime: '',
  graphicsSettings: '',
  characterName: '',
  caption: '',
  description: '',
  tags: [] as string[],
  focal: null as { x: number; y: number } | null,
})
const known = computed(() => (capture.value?.zone ? [capture.value.zone] : []))
const { zones, nameOf, read } = useZoneSuggestions(toRef(form, 'zone'), known)
const errors = ref<Record<string, string>>({})
const error = ref<string>()
const saving = ref(false)
const saved = ref(false)

onMounted(async () => {
  try {
    const found = await api.myPhoto(props.photoId)
    capture.value = found
    Object.assign(form, {
      title: found.title ?? '',
      zone: found.zone ? nameOf(found.zone) : (found.zoneCustom ?? ''),
      inGameTime: found.inGameTime ?? '',
      graphicsSettings: found.graphicsSettings ?? '',
      characterName: found.characterName ?? '',
      caption: found.caption ?? '',
      description: found.description ?? '',
      tags: found.tags,
      focal: found.focalX === null || found.focalY === null ? null : { x: found.focalX, y: found.focalY },
    })
  } catch (thrown) {
    error.value = t(errorMessageKey(thrown))
  }
})

const covering = ref(false)
const covered = ref(false)
async function useAsCover() {
  covering.value = true
  error.value = undefined
  try {
    await api.updateMe({ coverPhotoId: props.photoId })
    covered.value = true
  } catch (thrown) {
    error.value = t(errorMessageKey(thrown))
  } finally {
    covering.value = false
  }
}

// Images exist for these statuses only (T-25b); the others have nothing to point at
const image = computed(() => {
  const status = capture.value?.status
  if (!status || !['published', 'pending_review', 'hidden'].includes(status)) return undefined
  return `/img/${props.photoId}/1200${status === 'published' ? '' : '?preview=1'}`
})

function body(): UpdatePhotoBody {
  const zone = read()
  return {
    title: form.title,
    ...(zone.zone ? { zone: zone.zone } : zone.zoneCustom ? { zoneCustom: zone.zoneCustom } : { zone: null }),
    inGameTime: form.inGameTime,
    graphicsSettings: form.graphicsSettings,
    characterName: form.characterName,
    caption: form.caption,
    description: form.description,
    tags: form.tags,
    focalX: form.focal?.x ?? null,
    focalY: form.focal?.y ?? null,
  }
}

async function save() {
  saving.value = true
  saved.value = false
  errors.value = {}
  error.value = undefined
  try {
    await api.updatePhoto(props.photoId, body())
    saved.value = true
  } catch (thrown) {
    const details = thrown instanceof ApiError ? thrown.details : undefined
    if (details?.field && details.reason)
      errors.value = { [details.field]: t(`upload.errors.${details.reason}`, t('upload.errors.invalid')) }
    else error.value = t(errorMessageKey(thrown))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="edit" aria-labelledby="edit-title">
    <h1 id="edit-title" class="title">{{ t('captures.edit.title') }}</h1>
    <form v-if="capture" class="form" novalidate @submit.prevent="save">
      <FocalPicker v-if="image" v-model="form.focal" :src="image" />
      <UiInput v-model="form.title" :label="t('upload.fields.title')" required maxlength="100" :error="errors.title" />
      <div class="grid">
        <ZoneField v-model="form.zone" :suggestions="zones" :error="errors.zone ?? errors.zoneCustom" />
        <UiInput v-model="form.inGameTime" :label="t('upload.fields.time')" type="time" :error="errors.inGameTime" />
        <GraphicsField v-model="form.graphicsSettings" :error="errors.graphicsSettings" />
        <UiInput
          v-model="form.characterName"
          :label="t('upload.fields.character')"
          maxlength="100"
          :error="errors.characterName"
        />
      </div>
      <UiInput v-model="form.caption" :label="t('upload.fields.caption')" maxlength="140" :error="errors.caption" />
      <UiInput
        v-model="form.description"
        :label="t('upload.fields.description')"
        multiline
        rows="3"
        maxlength="1000"
        :error="errors.description"
      />
      <TagsField v-model="form.tags" :error="errors.tags" />
      <p v-if="saved" class="saved" role="status">{{ t('captures.edit.saved') }}</p>
      <div class="actions">
        <UiButton type="submit" size="lg" :disabled="saving || !form.title.trim()">{{
          t('captures.edit.save')
        }}</UiButton>
        <UiButton :to="localePath('/my-captures')" variant="secondary" size="lg">{{
          t('captures.edit.back')
        }}</UiButton>
      </div>
    </form>
    <!-- T-57z: a published capture becomes the banner of the profile -->
    <div v-if="capture?.status === 'published'" class="cover">
      <UiButton variant="secondary" :disabled="covering" @click="useAsCover">{{ t('captures.edit.cover') }}</UiButton>
      <p v-if="covered" role="status">{{ t('captures.edit.coverSet') }}</p>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.cover {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
}

.cover p {
  margin: 0;
  color: var(--color-text-muted);
}

.edit,
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.grid {
  display: grid;
  gap: var(--space-4);
}

@media (width >= 768px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.saved,
.error {
  margin: 0;
}

.saved {
  color: var(--color-success);
}

.error {
  color: var(--color-danger);
}
</style>
