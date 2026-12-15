<script setup lang="ts">
import { useActiveSecret } from '~/features/surprises/useActiveSecret'
// Site footer (Footer mockup): legal links and the language switch (US-62.2), named in its own language. "Report a
// bug" comes with T-60; the ad slot and "Support the site" with their flag (v1.x). "Cookie settings" opens the
// cookie panel (US-61.4), which links to the cookie policy.
const { t, locale, locales } = useI18n()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()

const links = computed(() => [
  { to: localePath('/legal'), label: t('layout.legalNotice') },
  { to: localePath('/terms'), label: t('layout.terms') },
  { to: localePath('/privacy'), label: t('layout.privacy') },
])
// The star shows only while a secret quest is active (US-81.1, US-81.10)
const activeQuest = useActiveSecret()
const emit = defineEmits<{ openSecret: [] }>()
const { panelOpen } = useConsent()
const { openModal: openBugReport } = useBugReportModal()
// shortcut: before hydration (or without JS), going from /fr to / is sent back to /fr by the cookie; add a server
// route that sets the cookie if users report it
const other = computed(() => locales.value.find((l) => l.code !== locale.value)!)
</script>

<template>
  <footer class="footer">
    <nav :aria-label="t('layout.footerNav')" class="links">
      <NuxtLink :to="localePath('/feedback')" class="link report-link" @click.prevent="openBugReport">
        <svg
          width="16"
          height="16"
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path
            d="M16 11a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z M16 3v4 M16 25v4 M3 16h4 M25 16h4 M6.8 6.8l2.8 2.8 M22.4 22.4l2.8 2.8 M6.8 25.2l2.8-2.8 M22.4 9.6l2.8-2.8"
          />
        </svg>
        <span>{{ t('layout.reportBug') }}</span>
      </NuxtLink>
      <NuxtLink v-for="link in links" :key="link.to" :to="link.to" class="link">{{ link.label }}</NuxtLink>
      <button type="button" class="link button" @click="panelOpen = true">{{ t('layout.cookieSettings') }}</button>
      <NuxtLink :to="switchLocalePath(other.code)" :lang="other.language" :hreflang="other.language" class="link">
        {{ other.name }}
      </NuxtLink>
    </nav>
    <p class="brand">
      © Legendary Shots
      <button
        v-if="activeQuest"
        type="button"
        class="secret-trigger"
        :aria-label="t('secrets.trigger')"
        @click="emit('openSecret')"
      >
        ✦
      </button>
    </p>
  </footer>
</template>

<style scoped>
.footer {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-6);
  align-items: center;
  justify-content: space-between;
  width: 100%;
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--space-6) max(var(--space-4), env(safe-area-inset-right)) var(--space-6)
    max(var(--space-4), env(safe-area-inset-left));
  border-top: var(--border-width) solid var(--color-border-subtle);
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.links {
  display: flex;
  flex-wrap: wrap;
  column-gap: var(--space-4);
}

.link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--control-md);
  min-height: var(--control-md);
  color: inherit;
  text-decoration: none;
}

.button {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
}

.link:hover {
  color: var(--color-text);
  text-decoration: underline;
}

.report-link {
  gap: var(--space-1-5);
}

.secret-trigger {
  margin-left: var(--space-2);
  padding: 0 var(--space-1);
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  opacity: 0.45;
  cursor: pointer;
}

.secret-trigger:hover {
  color: var(--color-gold);
  opacity: 1;
}
</style>
