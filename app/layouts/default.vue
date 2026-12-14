<script setup lang="ts">
// Shared layout: skip link first (US-75.1), the cookie panel (US-61.1), header, content, footer and, below 768 px, the tab bar (US-67.1).
// It keeps the bell's counter fresh for the member (US-35.1).
import AchievementToast from '~/features/achievements/AchievementToast.vue'
import AdSlot from '~/features/ads/AdSlot.vue'
import NeedGreedModal from '~/features/surprises/NeedGreedModal.vue'
import SecretTerminal from '~/features/surprises/SecretTerminal.vue'
import { createSequenceDetector, KONAMI_SEQUENCE } from '~/features/surprises/konami'
import { isIdle, withAfkPrefix } from '~/features/surprises/eggs'
import { useEggState } from '~/features/surprises/useEggs'
import ConsentPanel from '~/features/consent/ConsentPanel.vue'
import BugReportModal from '~/features/feedback/BugReportModal.vue'
import AppFooter from '~/features/layout/AppFooter.vue'
import AppHeader from '~/features/layout/AppHeader.vue'
import AppTabBar from '~/features/layout/AppTabBar.vue'
import OfflineBanner from '~/features/layout/OfflineBanner.vue'
import InstallBanner from '~/features/pwa/InstallBanner.vue'
import UpdateToast from '~/features/pwa/UpdateToast.vue'
import { useUnreadPolling } from '~/features/notifications/useUnread'

const flags = useFeatureFlags()
// 07 § Header: on the home, the header is transparent over the hero
const route = useRoute()
const localePath = useLocalePath()
const overHero = computed(() => route.path === localePath('/'))
const adFreeRoute = computed(() => ['/signin', '/signup', '/upload', '/settings'].some((p) => route.path.endsWith(p)))
const { me } = await useMe()
const username = computed(() => me.value?.username)
useUnreadPolling(computed(() => Boolean(me.value)))
const lootOpen = ref(false)
const secretOpen = ref(false)
const feedKonami = createSequenceDetector(KONAMI_SEQUENCE, () => {
  if (flags.value.easterEggs) lootOpen.value = true
})
function onKey(e: KeyboardEvent) {
  if (flags.value.easterEggs) feedKonami(e.key, e.target)
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

// AFK mode (US-80.5): five minutes without a click, key or scroll while the tab is visible; the next one clears it
const { afk } = useEggState()
let lastActivity = Date.now()
const onActivity = () => {
  lastActivity = Date.now()
  afk.value = false
}
const checkIdle = () => {
  if (flags.value.easterEggs && document.visibilityState === 'visible' && isIdle(lastActivity, Date.now()))
    afk.value = true
}
const ACTIONS = ['pointerdown', 'keydown', 'scroll'] as const
let idleTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  for (const name of ACTIONS) window.addEventListener(name, onActivity, { passive: true })
  idleTimer = setInterval(checkIdle, 15_000)
})
onBeforeUnmount(() => {
  for (const name of ACTIONS) window.removeEventListener(name, onActivity)
  clearInterval(idleTimer)
})
useHead({ titleTemplate: (title) => withAfkPrefix(title ?? 'Legendary Shots', afk.value) })
</script>

<template>
  <div class="layout">
    <a href="#content" class="skip-link">{{ $t('layout.skipToContent') }}</a>
    <BugReportModal />
    <AppHeader
      :flags="flags"
      :username="username"
      :avatar-url="me?.avatarUrl ?? null"
      :staff="me?.role === 'admin' || me?.role === 'moderator'"
      :over-hero="overHero"
    />
    <OfflineBanner />
    <main id="content" tabindex="-1" class="content"><slot /></main>
    <InstallBanner />
    <AdSlot v-if="flags.ads && !adFreeRoute" placement="footer" />
    <AppFooter @open-secret="secretOpen = true" />
    <!-- Last: sticks to the bottom of the screen, then rests under the footer, hiding nothing for good (Q110) -->
    <ConsentPanel />
    <UpdateToast />
    <AppTabBar :flags="flags" :username="username" />
    <NeedGreedModal :open="lootOpen" @close="lootOpen = false" />
    <SecretTerminal v-if="flags.secrets" :open="secretOpen" @close="secretOpen = false" />
    <AchievementToast v-if="flags.achievements" />
  </div>
</template>

<style scoped>
/* clip, not hidden: the header stays sticky; the hero of the home spans 100vw, scrollbar included */
.layout {
  display: flex;
  flex-direction: column;
  min-height: 100svh;
  overflow-x: clip;
}

.skip-link {
  position: absolute;
  top: var(--space-2);
  left: var(--space-2);
  z-index: var(--z-toast);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-weight: var(--weight-semibold);
  transform: translateY(-200%);
}

.skip-link:focus {
  transform: none;
}

.content {
  flex: 1;
  width: 100%;
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--space-4) max(var(--space-4), env(safe-area-inset-right)) var(--space-8)
    max(var(--space-4), env(safe-area-inset-left));
}

/* Focused by code after a navigation or a form (screen readers), never by the user: no ring */
.content:focus {
  outline: none;
  box-shadow: none;
}

/* Room for the fixed tab bar */
@media (width < 768px) {
  .layout {
    padding-bottom: calc(var(--tab-bar-height) + env(safe-area-inset-bottom));
  }
}
</style>
