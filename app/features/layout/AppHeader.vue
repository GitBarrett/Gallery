<script setup lang="ts">
// Shared header (07-design.md § Header): one line from 1180 px, icon-only navigation from 768 px, below that the
// emblem, search icon and profile or Sign in (the tab bar takes the navigation), hidden while scrolling down.
import type { FeatureFlags } from '~/composables/useFeatureFlags'
import UnreadBadge from '~/features/notifications/UnreadBadge.vue'
import SearchSuggestions from '~/features/search/SearchSuggestions.vue'
import SignoutButton from '~/features/auth/SignoutButton.vue'
import { useSuggestions } from '~/features/search/useSuggestions'
import { registerPoke } from '~/features/surprises/eggs'
import { useSeason } from '~/features/surprises/useEggs'
import NavIcon from './NavIcon.vue'
import KitIcon, { type KitIconName } from '~/components/ui/KitIcon.vue'

// overHero: the home, where the header lies transparent over the hero (07 § Header) and scrolls away with it
const props = defineProps<{
  flags: FeatureFlags
  username?: string
  avatarUrl?: string | null
  staff?: boolean
  overHero?: boolean
}>()
const { t, locale, locales } = useI18n()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
// The language selector (T-57t): the same page in the other language
const other = computed(() => locales.value.find((l) => l.code !== locale.value)!)
const online = useOnline()
// The site's suggestions rather than the browser's history (US-21.3); without JavaScript, the form's GET still works
const query = ref('')
const search = useSuggestions(query, (q) => navigateTo({ path: localePath('/search'), query: { q } }))
const { suggestions, open, active, combobox } = search

const items = computed(() =>
  (
    [
      { to: localePath('/explore'), label: t('layout.explore'), icon: 'explore', on: true },
      {
        to: localePath('/leaderboard'),
        label: t('layout.leaderboard'),
        icon: 'leaderboard',
        on: props.flags.leaderboard,
      },
      { to: localePath('/contests'), label: t('layout.contests'), icon: 'contests', on: props.flags.contests },
      {
        to: localePath('/collections'),
        label: t('layout.collections'),
        icon: 'collections',
        on: props.flags.collections,
      },
    ] satisfies { to: string; label: string; icon: KitIconName; on: boolean }[]
  ).filter((item) => item.on),
)

// The account menu (profile, settings and its sections, administration, sign out) opens from the avatar
const settingsSections = [
  { hash: 'profile', label: 'layout.sectionProfile' },
  { hash: 'account', label: 'layout.sectionAccount' },
  { hash: 'notifications', label: 'layout.sectionNotifications' },
  { hash: 'sessions', label: 'layout.sectionSessions' },
  { hash: 'data', label: 'layout.sectionData' },
  { hash: 'delete', label: 'layout.sectionDelete' },
]
const menuOpen = ref(false)
const account = ref<HTMLElement>()
function onAccountFocusOut(event: FocusEvent) {
  if (!account.value?.contains(event.relatedTarget as Node | null)) menuOpen.value = false
}

const hidden = ref(false)
let lastY = 0
function onScroll() {
  hidden.value = window.scrollY > lastY && window.scrollY > 64
  lastY = window.scrollY
}
onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
// Logo eggs: ten clicks within five seconds show « Stop poking me! » for three seconds (US-80.4); the season
// adds an accessory to the logo (US-80.6)
const season = useSeason()
const pokes = ref<number[]>([])
const poked = ref(false)
let pokedTimer: ReturnType<typeof setTimeout> | undefined
function onLogoClick() {
  if (!props.flags.easterEggs) return
  const result = registerPoke(pokes.value, Date.now())
  pokes.value = result.pokes
  if (!result.poked) return
  poked.value = true
  clearTimeout(pokedTimer)
  pokedTimer = setTimeout(() => (poked.value = false), 3_000)
}

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  clearTimeout(pokedTimer)
})
</script>

<template>
  <header class="header" :class="{ hidden, 'over-hero': overHero }">
    <div class="bar">
      <NuxtLink :to="localePath('/')" class="home" @click="onLogoClick">
        <UiLogoMark class="logo-full" />
        <UiLogoMark compact class="logo-compact" />
        <span v-if="season" class="accessory" :class="season" aria-hidden="true"></span>
        <span v-if="poked" class="poke" role="status">{{ t('eggs.poke') }}</span>
      </NuxtLink>
      <nav :aria-label="t('layout.mainNav')" class="nav">
        <NuxtLink v-for="item in items" :key="item.to" :to="item.to" class="nav-link">
          <KitIcon :name="item.icon" size="sm" />
          <span class="label">{{ item.label }}</span>
        </NuxtLink>
      </nav>
      <form class="search" role="search" :action="localePath('/search')" method="get" @submit.prevent="search.submit">
        <NavIcon name="search" class="search-glyph" />
        <label for="header-search" class="visually-hidden">{{ t('layout.search') }}</label>
        <input
          id="header-search"
          v-model="query"
          type="search"
          v-bind="combobox"
          name="q"
          :placeholder="t('layout.searchPlaceholder')"
          class="search-input"
          @input="search.typed"
          @keydown="search.onKey"
          @blur="search.close"
        />
        <SearchSuggestions
          :id="search.id"
          :open="open"
          :suggestions="suggestions"
          :active="active"
          @pick="search.pick"
        />
      </form>
      <NuxtLink :to="localePath('/search')" class="icon-link mobile-only" :aria-label="t('layout.search')">
        <NavIcon name="search" />
      </NuxtLink>
      <!-- Offline, uploading is impossible (US-64.3): disabled, with the reason -->
      <UiButton
        :to="localePath('/upload')"
        :disabled="!online"
        :title="online ? undefined : t('offline.banner')"
        class="desktop-only"
        ><NavIcon name="upload" />{{ t('layout.upload') }}</UiButton
      >
      <NuxtLink
        :to="switchLocalePath(other.code)"
        :lang="other.language"
        :hreflang="other.language"
        :title="other.name"
        class="icon-link language"
        ><span aria-hidden="true">{{ other.code.toUpperCase() }}</span
        ><span class="visually-hidden">{{ other.name }}</span></NuxtLink
      >
      <template v-if="username">
        <UiButton v-if="staff" :to="localePath('/admin')" variant="secondary" class="desktop-only admin-link">{{
          t('admin.title')
        }}</UiButton>
        <NuxtLink :to="localePath('/notifications')" class="icon-link bell desktop-only">
          <KitIcon name="notifications" size="sm" />
          <span class="visually-hidden">{{ t('layout.notifications') }}</span>
          <UnreadBadge />
        </NuxtLink>
        <div ref="account" class="account" @focusout="onAccountFocusOut" @keydown.esc="menuOpen = false">
          <button
            type="button"
            class="icon-link account-toggle"
            :aria-label="t('layout.accountMenu')"
            aria-haspopup="true"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
          >
            <UiAvatar :src="avatarUrl ?? null" :name="username" />
          </button>
          <ul v-if="menuOpen" class="account-menu" @click="menuOpen = false">
            <li>
              <NuxtLink :to="localePath(`/u/${username}`)">{{ t('layout.myProfile') }}</NuxtLink>
            </li>
            <li>
              <NuxtLink :to="localePath('/settings')">{{ t('layout.settings') }}</NuxtLink>
            </li>
            <li v-for="section in settingsSections" :key="section.hash" class="section-link">
              <NuxtLink :to="{ path: localePath('/settings'), hash: `#${section.hash}` }">{{
                t(section.label)
              }}</NuxtLink>
            </li>
            <li v-if="staff">
              <NuxtLink :to="localePath('/admin')">{{ t('admin.title') }}</NuxtLink>
            </li>
            <li><SignoutButton /></li>
          </ul>
        </div>
      </template>
      <UiButton v-else :to="localePath('/signin')" variant="secondary" class="signin">{{
        t('layout.signIn')
      }}</UiButton>
    </div>
  </header>
</template>

<style scoped>
/* One line at every width: the header squeezes before the label breaks */
.signin {
  white-space: nowrap;
}

.account {
  position: relative;
}

.account-toggle {
  cursor: pointer;
}

.account-menu {
  position: absolute;
  top: calc(100% + var(--space-2));
  right: 0;
  z-index: var(--z-header);
  display: grid;
  gap: var(--space-1);
  min-width: 12rem;
  margin: 0;
  padding: var(--space-2);
  list-style: none;
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.account-menu a {
  display: block;
  padding: var(--space-2) var(--space-3);
  color: var(--color-text);
  text-decoration: none;
  border-radius: var(--radius-sm);
}

.account-menu a:hover,
.account-menu a:focus-visible {
  background: var(--color-surface-raised);
}

.header {
  position: sticky;
  top: 0;
  z-index: var(--z-header);
  padding-top: env(safe-area-inset-top);
  border-bottom: var(--border-width) solid var(--color-border-subtle);
  background: var(--color-surface);
  transition: transform var(--duration-normal) var(--ease-out);
}

/* Out of the flow, over the hero, whose top scrim keeps it readable */
.header.over-hero {
  position: absolute;
  right: 0;
  left: 0;
  border-bottom-color: transparent;
  background: transparent;
}

.bar {
  container: bar / inline-size;
  display: flex;
  gap: var(--space-2);
  align-items: center;
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--space-2) max(var(--space-3), env(safe-area-inset-right)) var(--space-2)
    max(var(--space-3), env(safe-area-inset-left));
}

.home {
  display: flex;
  flex: none;
  justify-content: center;
  min-width: var(--control-md);
  margin-right: auto;
  text-decoration: none;
}

.nav {
  gap: var(--space-0-5);
}

.nav-link,
.icon-link {
  display: inline-flex;
  flex: none;
  gap: var(--space-1-5);
  align-items: center;
  justify-content: center;
  min-width: var(--control-md);
  height: var(--control-md);
  padding: 0 var(--space-1-5);
  border-radius: var(--radius-md);
  color: var(--color-text-soft);
  font-weight: var(--weight-semibold);
  text-decoration: none;
  white-space: nowrap;
}

.icon-link {
  padding: 0;
}

.bell {
  position: relative;
}

.language {
  min-width: 0;
  padding-inline: var(--space-1);
  font-size: var(--text-sm);
  letter-spacing: 0.05em;
}

.nav-link:hover,
.icon-link:hover,
.nav-link[aria-current='page'] {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.search {
  position: relative;
  flex: 1 1 16rem;
  gap: var(--space-2);
  align-items: center;
  min-width: 0;
  padding: 0 var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.search:focus-within {
  box-shadow: var(--focus-ring);
}

.search-glyph {
  flex: none;
  width: 1.125rem;
  color: var(--color-text-faint);
}

.search-input {
  flex: 1;
  min-width: 0;
  height: var(--control-md);
  padding-inline-start: var(--space-2);
  border: 0;
  outline: none;
  background: transparent;
}

/* The ring is drawn on the frame (.search:focus-within) */
.search-input:focus-visible {
  box-shadow: none;
}

/* Easter eggs (US-80.4, US-80.6): the accessory sits on the emblem, the poke bubble under it */
.bar .home {
  position: relative;
}

.accessory {
  position: absolute;
  top: -0.25rem;
  right: -0.25rem;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 50%;
  pointer-events: none;
}

.accessory.anniversary {
  background: var(--color-accent);
}

.accessory.halloween {
  background: var(--color-danger);
}

.poke {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: var(--z-dropdown);
  padding: var(--space-1) var(--space-2);
  border: var(--border-width) solid var(--color-accent);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: var(--color-text);
  white-space: nowrap;
}

/* Prefixed by .bar to beat the root styles of UiLogoMark and UiButton */
.bar .logo-full,
.bar .nav,
.bar .search,
.bar .desktop-only {
  display: none;
}

/* Hidden while scrolling down on mobile, unless it holds the keyboard focus */
@media (width < 768px) {
  .hidden:not(:focus-within) {
    transform: translateY(-100%);
  }
}

@media (width >= 768px) {
  .home {
    margin-right: 0;
  }

  .bar .logo-compact,
  .bar .mobile-only {
    display: none;
  }

  .bar .logo-full,
  .bar .nav,
  .bar .search,
  .bar .desktop-only {
    display: flex;
  }
}

/* Labels stay on a full bar: a container query measures the content box, so a 1280 px bar (--content-max) with 12 px
   sides has 1256 px inside. Below that, the labels go and the search keeps about 230 px beside them. The label stays
   for screen readers. */
@container bar (width < 1256px) {
  .label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}

@media (width < 1180px) {
  /* Under 1180 px the search needs the room: the staff link stays in the account menu */
  .bar .admin-link {
    display: none;
  }

  /* The mark alone, so the search keeps its room (the wordmark is about 200 px) */
  .bar .logo-full {
    display: none;
  }

  .bar .logo-compact {
    display: flex;
  }
}
</style>
