<script setup lang="ts">
// Add a capture to an existing or new collection (US-34.1, v1.x, T-61).
import type { CollectionSummary } from '~~/shared/contracts/social'
import { api, errorMessageKey } from '~/services/api'

const props = defineProps<{ photoId: string }>()
const { t } = useI18n()
const dialog = ref<HTMLDialogElement>()
const collections = ref<CollectionSummary[]>([])
const loading = ref(false)
const busy = ref(false)
const status = ref<string>()
const error = ref<string>()
const newName = ref('')
const newPublic = ref(false)

async function open() {
  status.value = undefined
  error.value = undefined
  dialog.value?.showModal()
  loading.value = true
  try {
    const res = await api.myCollections()
    collections.value = res.items
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    loading.value = false
  }
}

function close() {
  dialog.value?.close()
}

async function addExisting(collection: CollectionSummary) {
  if (busy.value) return
  busy.value = true
  error.value = undefined
  try {
    await api.addToCollection(collection.id, { photoId: props.photoId })
    collection.photoCount += 1
    status.value = t('collections.added', { name: collection.name })
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}

async function createAndAdd() {
  const name = newName.value.trim()
  if (!name || busy.value) return
  busy.value = true
  error.value = undefined
  try {
    const created = await api.createCollection({ name, isPublic: newPublic.value })
    await api.addToCollection(created.id, { photoId: props.photoId })
    created.photoCount = 1
    collections.value.unshift(created)
    newName.value = ''
    newPublic.value = false
    status.value = t('collections.added', { name: created.name })
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="save-collection">
    <UiButton variant="secondary" @click="open">{{ t('collections.addAction') }}</UiButton>
    <dialog ref="dialog" class="dialog" :aria-labelledby="`col-title-${photoId}`" @click.self="close">
      <div class="dialog-body">
        <header class="dialog-header">
          <h2 :id="`col-title-${photoId}`" class="dialog-title">{{ t('collections.addTitle') }}</h2>
          <button type="button" class="close" :aria-label="t('collections.close')" @click="close">×</button>
        </header>

        <p v-if="status" class="status" role="status">{{ status }}</p>
        <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

        <ul v-if="collections.length" class="list">
          <li v-for="col in collections" :key="col.id" class="item">
            <span class="item-info">
              <span class="item-name">{{ col.name }}</span>
              <span class="item-count">{{ t('collections.count', { count: col.photoCount }, col.photoCount) }}</span>
            </span>
            <UiButton variant="secondary" :disabled="busy" @click="addExisting(col)">
              {{ t('collections.addToExisting') }}
            </UiButton>
          </li>
        </ul>
        <p v-else-if="!loading" class="empty">{{ t('collections.empty') }}</p>

        <form class="create" @submit.prevent="createAndAdd">
          <h3 class="create-title">{{ t('collections.createTitle') }}</h3>
          <label class="field">
            <span>{{ t('collections.nameLabel') }}</span>
            <input
              v-model="newName"
              type="text"
              maxlength="80"
              required
              :placeholder="t('collections.namePlaceholder')"
              class="input"
            />
          </label>
          <label class="checkbox">
            <input v-model="newPublic" type="checkbox" />
            <span>{{ t('collections.publicLabel') }}</span>
          </label>
          <UiButton type="submit" :disabled="busy || !newName.trim()">{{ t('collections.createSubmit') }}</UiButton>
        </form>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.dialog {
  width: min(440px, calc(100vw - var(--space-6)));
  padding: 0;
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.dialog::backdrop {
  background: rgb(0 0 0 / 70%);
}

.dialog-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4);
}

.dialog-header {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: space-between;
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

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  max-height: 220px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.item {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
}

.item-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.item-name {
  font-weight: 600;
}

.item-count,
.empty {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.create {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-3);
  border-top: var(--border-width) solid var(--color-border-subtle);
}

.create-title {
  margin: 0;
  font-size: var(--text-base);
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.input {
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-text);
}

.checkbox {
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
