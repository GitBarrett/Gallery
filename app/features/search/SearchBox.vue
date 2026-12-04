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
</script>

<template>
  <form class="box" role="search" @submit.prevent="search.submit">
    <label :for="id" class="visually-hidden">{{ t('layout.search') }}</label>
    <input
      :id="id"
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

.input {
  flex: 1;
  min-width: 0;
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}

.input:focus-visible {
  box-shadow: var(--focus-ring);
}
</style>
