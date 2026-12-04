<script setup lang="ts">
// List of a search field's suggestions (useSuggestions), under the field; a suggestion clicked runs the search.
import type { Suggestion } from './useSuggestions'

defineProps<{ id: string; open: boolean; suggestions: Suggestion[]; active: number }>()
const emit = defineEmits<{ pick: [label: string] }>()
const { t } = useI18n()
</script>

<template>
  <ul v-show="open" :id="`${id}-list`" class="list" role="listbox" :aria-label="t('search.suggestions')">
    <li
      v-for="(suggestion, index) in suggestions"
      :id="`${id}-${suggestion.id}`"
      :key="suggestion.id"
      class="option"
      role="option"
      :aria-selected="index === active"
      @mousedown.prevent="emit('pick', suggestion.label)"
    >
      <span>{{ suggestion.kind === 'tag' ? `#${suggestion.label}` : suggestion.label }}</span>
      <span class="kind">{{ t(`search.kinds.${suggestion.kind}`) }}</span>
    </li>
  </ul>
</template>

<style scoped>
.list {
  position: absolute;
  z-index: var(--z-dropdown);
  top: 100%;
  right: 0;
  left: 0;
  margin: var(--space-1) 0 0;
  padding: var(--space-1) 0;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  list-style: none;
}

.option {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: space-between;
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  cursor: pointer;
}

.option[aria-selected='true'],
.option:hover {
  background: var(--color-surface);
}

.kind {
  color: var(--color-text-faint);
  font-size: var(--text-sm);
}
</style>
