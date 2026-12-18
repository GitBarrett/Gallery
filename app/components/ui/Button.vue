<script setup lang="ts">
// Design system button (Main and SignIn mockups): main action in gold, secondary outlined, ghost discreet.
// Becomes a link when it leads to a page; disabled, it stays a button (a link has no disabled state).
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost'
    size?: 'md' | 'lg'
    to?: string
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    block?: boolean
  }>(),
  { variant: 'primary', size: 'md', to: undefined, type: 'button' },
)
</script>

<template>
  <NuxtLink v-if="to && !disabled" :to="to" class="button" :class="[variant, size, { block }]">
    <slot />
  </NuxtLink>
  <button v-else :type="type" :disabled="disabled" class="button" :class="[variant, size, { block }]">
    <slot />
  </button>
</template>

<style scoped>
.button {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: center;
  min-height: var(--control-md);
  padding: 0 var(--space-4);
  border: var(--border-width) solid transparent;
  border-radius: var(--radius-md);
  font-size: var(--text-md);
  font-weight: var(--weight-semibold);
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out),
    transform var(--duration-fast) var(--ease-out);
}

.lg {
  min-height: var(--control-xl);
  padding: 0 var(--space-6);
  font-size: var(--text-lg);
}

.block {
  width: 100%;
}

.primary {
  position: relative;
  overflow: hidden;
  background: var(--color-accent);
  color: var(--color-on-accent);
}

/* stylelint-disable scale-unlimited/declaration-strict-value */
.primary::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 25%, rgb(255 255 255 / 38%) 50%, transparent 75%);
  transform: translateX(-130%);
  pointer-events: none;
}

.primary:not(:disabled):hover {
  background: var(--color-accent-hover);
  outline: 1px solid var(--color-on-accent);
  outline-offset: -3px;
  box-shadow: var(--shadow-quest-glow);
  transform: translateY(-1px);
}

.primary:not(:disabled):hover::after {
  transform: translateX(130%);
  transition: transform 0.55s var(--ease-out);
}
/* stylelint-enable scale-unlimited/declaration-strict-value */

.secondary {
  border-color: var(--color-border);
  background: transparent;
  color: var(--color-text);
}

.secondary:hover {
  background: var(--color-surface-hover);
}

.ghost {
  background: transparent;
  color: var(--color-text-soft);
}

.ghost:hover {
  color: var(--color-text);
}

.button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .button {
    transition:
      background-color var(--duration-fast) var(--ease-out),
      border-color var(--duration-fast) var(--ease-out);
  }

  .primary::after {
    display: none;
  }

  .primary:not(:disabled):hover {
    transform: none;
  }
}
</style>
