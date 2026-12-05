<script setup lang="ts">
// The capture in full screen (T-57v, Photo mockup: round button at the foot of the image; a click on the image too).
// A native <dialog> rather than the Fullscreen API, which an iPhone only grants to videos: top layer, inert page,
// Escape closes it and focus returns to the opener. Any click closes it as well.
defineProps<{ photoId: string; alt: string; width: number; height: number }>()
const { t } = useI18n()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const open = () => dialog.value?.showModal()
defineExpose({ open })
</script>

<template>
  <div>
    <button type="button" class="button small" :aria-label="t('photo.fullscreen.open')" @click="open">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
    </button>
    <dialog ref="dialog" class="viewer" :aria-label="alt" @click="dialog?.close()">
      <UiWowImage :photo-id="photoId" :alt="alt" :width="width" :height="height" sizes="100vw" class="image" />
      <button type="button" class="button close" :aria-label="t('photo.fullscreen.close')" autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </dialog>
  </div>
</template>

<style scoped>
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--control-md);
  height: var(--control-md);
  padding: 0;
  border: var(--border-width) solid var(--color-tooltip-border);
  border-radius: var(--radius-pill);
  background: var(--color-veil);
  color: var(--color-white);
  cursor: pointer;
}

.button:focus-visible {
  box-shadow: var(--focus-ring);
}

.button svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

/* Discreet on the image: a circle of 36 px drawn in a touch area of 44 px (US-67.5) */
.small {
  position: relative;
  border-color: transparent;
  background: none;
}

.small::before {
  position: absolute;
  inset: calc((var(--control-md) - var(--control-sm)) / 2);
  border: var(--border-width) solid var(--color-tooltip-border);
  border-radius: var(--radius-pill);
  background: var(--color-veil);
  content: '';
}

.small svg {
  position: relative;
  width: 16px;
  height: 16px;
}

.viewer {
  width: 100vw;
  max-width: 100vw;
  height: 100dvh;
  max-height: 100dvh;
  padding: 0;
  border: 0;
  background: var(--color-bg);
  cursor: zoom-out;
}

.viewer[open] {
  display: flex;
  align-items: center;
  justify-content: center;
}

.viewer::backdrop {
  background: var(--color-backdrop);
}

/* The whole image in the screen, whatever its ratio */
.viewer .image {
  width: auto;
  max-width: 100%;
  height: auto;
  max-height: 100%;
  object-fit: contain;
}

.close {
  position: absolute;
  top: calc(var(--space-2) + env(safe-area-inset-top));
  right: var(--space-2);
}
</style>
