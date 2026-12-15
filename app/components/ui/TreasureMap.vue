<script setup lang="ts">
// The treasure map of the 404 page (US-81.11, T-74b): a hand-drawn map, a dotted path to an X, and the place name beside
// the X in the quest word style. Drawn here with the design tokens, not an image from the repository.
const props = defineProps<{ landmark: string | null }>()
const { t } = useI18n()
const label = computed(() =>
  props.landmark ? t('errorPage.mapLabel', { name: props.landmark }) : t('errorPage.mapLabelBare'),
)
</script>

<template>
  <figure class="map">
    <svg viewBox="0 0 640 360" role="img" :aria-label="label" class="chart">
      <path
        class="parchment"
        d="M24 30 Q60 14 120 26 T260 22 T400 30 T616 24 L620 330 Q560 346 480 334 T300 340 T140 332 T20 338 Z"
      />
      <path
        class="trail"
        d="M70 280 C120 250 140 300 200 270 S260 200 300 230 S380 290 420 240 S470 150 520 140"
        fill="none"
        stroke-dasharray="2 10"
        stroke-linecap="round"
      />
      <path class="cross" d="M508 128 L532 152 M532 128 L508 152" fill="none" stroke-linecap="round" />
    </svg>
    <UiQuestWord v-if="landmark" class="name">{{ landmark }}</UiQuestWord>
  </figure>
</template>

<style scoped>
.map {
  position: relative;
  width: 100%;
  max-width: 40rem;
  margin: 0;
}

.chart {
  display: block;
  width: 100%;
  height: auto;
}

.parchment {
  fill: var(--color-surface-raised);
  stroke: var(--color-border);
  stroke-width: 2;
}

.trail {
  stroke: var(--color-gold);
  stroke-width: 3;
}

.cross {
  stroke: var(--color-danger);
  stroke-width: 5;
}

/* Beside the X (at 81 % of the width, 39 % of the height) */
.name {
  position: absolute;
  top: 36%;
  left: 84%;
  transform: translateY(-50%);
}
</style>
