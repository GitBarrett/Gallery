<script setup lang="ts">
// Graphics settings of the upload and edit forms: a slider like the game's « Base Game Quality » (1 to 10), 0 for
// not given. Kept as the text « n/10 »; an older free text (« Ultra ») stays until the slider is moved.
const model = defineModel<string>({ required: true })
defineProps<{ error?: string }>()
const { t } = useI18n()
const id = useId()

const level = computed({
  get: () => Number(/^(\d+)\/10$/.exec(model.value)?.[1] ?? 0),
  set: (value: number) => (model.value = value ? `${value}/10` : ''),
})
const shown = computed(() =>
  level.value ? `${level.value} / 10` : model.value.trim() || t('upload.fields.graphicsNone'),
)
</script>

<template>
  <div class="graphics">
    <label :for="id" class="label">{{ t('upload.fields.graphics') }}</label>
    <div class="row">
      <input
        :id="id"
        v-model.number="level"
        type="range"
        min="0"
        max="10"
        step="1"
        class="slider"
        :aria-valuetext="shown"
        :aria-invalid="error ? 'true' : undefined"
      />
      <output :for="id" class="value">{{ shown }}</output>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.graphics {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
}

.label {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}

.row {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  min-height: var(--control-md);
}

.slider {
  flex: 1;
  min-width: 0;
  accent-color: var(--color-accent);
}

.value {
  min-width: 6ch;
  color: var(--color-text-soft);
  font-size: var(--text-sm);
  text-align: end;
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
