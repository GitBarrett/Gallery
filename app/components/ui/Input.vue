<script setup lang="ts">
// Form field (SignIn and Upload mockups): visible label always tied to the field, hint and error announced.
// Other attributes (autocomplete, maxlength, placeholder, rows…) go to the field; `multiline`: a text area (bio). Slot `action`: a link beside the label.
// `reveal` (password field, ASVS 2.1.12): texts of a button that shows the password in clear and hides it again; its
// accessible name ends with the label (« Show password »), never an aria-label, which would also name the field.
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  label: string
  hint?: string
  error?: string
  required?: boolean
  type?: string
  multiline?: boolean
  reveal?: { show: string; hide: string }
}>()
const model = defineModel<string>({ default: '' })
const id = useId()
const shown = ref(false)
const revealable = computed(() => Boolean(props.reveal) && props.type === 'password')
const describedBy = computed(
  () => [props.hint && `${id}-hint`, props.error && `${id}-error`].filter(Boolean).join(' ') || undefined,
)
</script>

<template>
  <div class="field">
    <div class="label-row">
      <label :for="id" class="label">
        {{ label }}<span v-if="required" class="required" aria-hidden="true"> *</span>
      </label>
      <slot name="action" />
    </div>
    <textarea
      v-if="multiline"
      :id="id"
      v-model="model"
      v-bind="$attrs"
      :required="required"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      class="input multiline"
      :class="{ invalid: error }"
    ></textarea>
    <div v-else class="control">
      <input
        :id="id"
        v-model="model"
        v-bind="$attrs"
        :type="shown ? 'text' : (type ?? 'text')"
        :required="required"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        class="input"
        :class="{ invalid: error, revealable }"
      />
      <button v-if="revealable && reveal" type="button" class="reveal" :aria-controls="id" @click="shown = !shown">
        {{ `${shown ? reveal.hide : reveal.show} ` }}<span class="visually-hidden">{{ label.toLowerCase() }}</span>
      </button>
    </div>
    <p v-if="hint" :id="`${id}-hint`" class="hint">{{ hint }}</p>
    <p v-if="error" :id="`${id}-error`" class="error">{{ error }}</p>
  </div>
</template>

<style scoped>
.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1-5);
}

.label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: var(--text-sm);
}

.label {
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}

.required {
  color: var(--color-accent);
}

.input {
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.control {
  position: relative;
  display: flex;
  flex-direction: column;
}

.revealable {
  padding-right: calc(var(--space-3) + 4.5rem);
}

.reveal {
  position: absolute;
  inset: 0 0 0 auto;
  min-width: var(--control-md);
  padding: 0 var(--space-3);
  border: 0;
  background: transparent;
  color: var(--color-text-soft);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  cursor: pointer;
}

.reveal:hover {
  color: var(--color-text);
}

.multiline {
  padding: var(--space-2) var(--space-3);
  resize: vertical;
}

.input:focus-visible {
  border-color: var(--color-accent);
}

.invalid {
  border-color: var(--color-danger);
}

.hint {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.error {
  color: var(--color-danger);
  font-size: var(--text-sm);
}
</style>
