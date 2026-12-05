<script setup lang="ts">
// Search field (US-21.3): the suggestions of useSuggestions; a suggestion or Enter runs the search.
import SearchSuggestions from './SearchSuggestions.vue'
import { useSuggestions } from './useSuggestions'

const props = defineProps<{ query: string }>()
const emit = defineEmits<{ search: [text: string] }>()
const { t } = useI18n()
const text = ref(props.query)
watch(
  () => props.query,
  (query) => (text.value = query),
)
const search = useSuggestions(text, (value) => emit('search', value))
const { id, suggestions, open, active, combobox } = search
const input = useTemplateRef<HTMLInputElement>('input')
// The native clear of type="search" only shows on a focused field, and never on iOS
function clear() {
  text.value = ''
  input.value?.focus()
}
</script>

<template>
  <form class="box" role="search" @submit.prevent="search.submit">
    <label :for="id" class="visually-hidden">{{ t('layout.search') }}</label>
    <span class="field">
      <input
        :id="id"
        ref="input"
        v-model="text"
        v-bind="combobox"
        type="search"
        name="q"
        class="input"
        :placeholder="t('layout.searchPlaceholder')"
        @input="search.typed"
        @keydown="search.onKey"
        @blur="search.close"
      />
      <button v-if="text" type="button" class="clear" :aria-label="t('search.clear')" @click="clear">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </span>
    <UiButton type="submit">{{ t('search.submit') }}</UiButton>
    <SearchSuggestions :id="id" :open="open" :suggestions="suggestions" :active="active" @pick="search.pick" />
  </form>
</template>

<style scoped>
.box {
  position: relative;
  display: flex;
  gap: var(--space-2);
}

.field {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
}

.input {
  flex: 1;
  min-width: 0;
  min-height: var(--control-md);
  padding: 0 var(--control-md) 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}

.input:focus-visible {
  box-shadow: var(--focus-ring);
}

.input::-webkit-search-cancel-button {
  display: none;
}

.clear {
  position: absolute;
  top: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--control-md);
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-soft);
  cursor: pointer;
}

.clear:hover {
  color: var(--color-text);
}

.clear svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-width: 2;
}
</style>
