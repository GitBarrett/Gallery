<script setup lang="ts">
// Card of the SignIn mockup, shared by /signin, /signup and the other account screens, on the screenshot of the home
// hero (T-57ai, Adrien 07/12/2026), veiled so the card stays readable; the card in the colours of an item tooltip. Its "Sign in" / "Create account" switch is made of
// links rather than ARIA tabs: each opens its own page; the `redirect` query follows. No switch once a form is sent.
defineProps<{ tab?: 'signin' | 'signup' }>()
const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const query = computed(() => (typeof route.query.redirect === 'string' ? { redirect: route.query.redirect } : {}))
</script>

<template>
  <div class="backdrop">
    <picture>
      <source media="(max-width: 720px)" srcset="/hero/home-720.webp" />
      <img
        src="/hero/home-2560.webp"
        srcset="/hero/home-1280.webp 1280w, /hero/home-2560.webp 2560w"
        sizes="100vw"
        width="2560"
        height="1440"
        alt=""
        class="image"
      />
    </picture>
    <section class="card">
      <nav v-if="tab" :aria-label="t('auth.tabs.label')" class="tabs">
        <NuxtLink
          v-for="each in ['signin', 'signup'] as const"
          :key="each"
          :to="{ path: localePath(`/${each}`), query }"
          :aria-current="each === tab ? 'page' : undefined"
          class="tab"
          >{{ t(`auth.tabs.${each}`) }}</NuxtLink
        >
      </nav>
      <slot />
    </section>
  </div>
</template>

<style scoped>
/* Across the whole width, out of the centred content column, from the header to the footer */
.backdrop {
  position: relative;
  left: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100vw;
  min-height: 70svh;
  margin: calc(-1 * var(--space-4)) 0;
  padding: var(--space-12) var(--space-4);
  overflow: hidden;
  translate: -50% 0;
}

.image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(55%); /* veiled: the card, not the landscape, holds the eye */
}

.card {
  position: relative; /* above the image, positioned before it */
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  max-width: var(--auth-card-max);
  padding: var(--space-6);
  border: var(--border-width) solid var(--color-tooltip-border);
  border-radius: var(--radius-md);
  background: var(--color-tooltip-bg);
  box-shadow: var(--shadow-tooltip);
}

.tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-bottom: var(--border-width) solid var(--color-border-subtle);
}

.tab {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--control-md);
  border-bottom: 2px solid transparent;
  color: var(--color-text-muted);
  font-family: var(--font-display);
  font-size: var(--text-md);
  font-weight: var(--weight-bold);
  text-decoration: none;
}

.tab[aria-current='page'] {
  border-bottom-color: var(--color-accent);
  color: var(--color-text);
}
</style>
