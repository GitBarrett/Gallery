<script setup lang="ts">
// Admin field to pick the word of the caption shown as a quest word (US-81.9). The change needs a recent
// reauthentication: a refusal for that reason opens the dialog, then the save runs again.
import ReauthDialog from '~/features/auth/ReauthDialog.vue'
import { api, ApiError, errorMessageKey } from '~/services/api'

const props = defineProps<{ photoId: string; questHighlight: string | null }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()

const word = ref(props.questHighlight ?? '')
const error = ref<string>()
const done = ref<string>()
const reauthOpen = ref(false)
/** The value waiting for the reauthentication. */
let waiting: string | null = null

async function save(highlight: string | null) {
  error.value = undefined
  done.value = undefined
  try {
    await api.setQuestHighlight(props.photoId, { highlight })
    done.value = t(highlight ? 'photo.questHighlight.saved' : 'photo.questHighlight.cleared')
    emit('saved')
  } catch (thrown) {
    if (thrown instanceof ApiError && thrown.details?.reason === 'reauth_required') {
      waiting = highlight
      reauthOpen.value = true
    } else if (thrown instanceof ApiError && thrown.details?.reason === 'not_in_caption')
      error.value = t('photo.questHighlight.notInCaption')
    else error.value = t(errorMessageKey(thrown))
  }
}

function submit() {
  const trimmed = word.value.trim()
  return save(trimmed === '' ? null : trimmed)
}

function clear() {
  word.value = ''
  return save(null)
}

/** Runs the save again once the reauthentication is done. */
function reauthenticated() {
  return save(waiting)
}
</script>

<template>
  <div>
    <form class="quest-highlight" @submit.prevent="submit">
      <UiInput
        id="quest-highlight-word"
        v-model="word"
        :label="t('photo.questHighlight.label')"
        :hint="t('photo.questHighlight.hint')"
        :error="error"
        maxlength="140"
      />
      <div class="actions">
        <UiButton type="submit">{{ t('photo.questHighlight.save') }}</UiButton>
        <UiButton type="button" variant="ghost" @click="clear">{{ t('photo.questHighlight.clear') }}</UiButton>
      </div>
      <p v-if="done" class="done" role="status">{{ done }}</p>
    </form>
    <ReauthDialog v-model:open="reauthOpen" @done="reauthenticated" />
  </div>
</template>

<style scoped>
.quest-highlight {
  display: grid;
  gap: var(--space-2);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.done {
  margin: 0;
  color: var(--color-success);
}
</style>
