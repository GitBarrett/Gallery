<script setup lang="ts">
// The quest word (US-81.8, T-74a): one style for every word of a secret quest, in the terminal, the 404 page, a caption
// and the Konami window. The star is decorative; the word stays text, selectable and read by screen readers.
</script>

<template>
  <span class="quest-word"><span class="star" aria-hidden="true">✦ </span><slot /></span>
</template>

<style scoped>
.quest-word {
  white-space: nowrap;
  font-family: var(--font-display);
  font-style: normal;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--color-quest);
  text-shadow: var(--shadow-quest-glow);
}

.star {
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value -- the star is sized from the word (0.8em, Quest-1) */
  font-size: 0.8em;
}
</style>
