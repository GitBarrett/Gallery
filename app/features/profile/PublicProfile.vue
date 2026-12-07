<script setup lang="ts">
// Public profile (US-05.3, Profile mockup): avatar, username, bio, membership date, then the public captures, newest
// first (on one's own profile, the progress of each towards its next tier, 07 § Qualité). The avatar is the initial
// when the member has none; statistics and the Follow / Share buttons come with the follows (v1.x). The member's own
// profile leads to « My captures » and the settings (sign-out).
import type { ProfileResponse } from '~~/shared/contracts/auth'
import { shownCount } from '~~/shared/domain/counters'
import GalleryGrid from '~/features/gallery/GalleryGrid.vue'
import ReportButton from '~/features/moderation/ReportButton.vue'
import { api, errorMessageKey } from '~/services/api'
import SocialLinks from './SocialLinks.vue'
import { useProfileCaptures } from './useProfileCaptures'
import { useProfileLikes } from './useProfileLikes'

const props = defineProps<{ profile: ProfileResponse; own: boolean }>()
const feed = await useProfileCaptures(props.profile.username)
const liked = props.own ? await useProfileLikes(props.profile.username) : undefined
const tab = ref<'captures' | 'liked' | 'collections' | 'achievements'>('captures')
const { t, locale } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const settings = usePublicSettings()
const followsEnabled = computed(() => settings.value?.features.follows ?? false)
const collectionsEnabled = computed(() => settings.value?.features.collections ?? false)
const achievementsEnabled = computed(() => settings.value?.features.achievements ?? false)
const { me } = await useMe()
const userAchievements = achievementsEnabled.value
  ? await useAsyncData(`profile-achievements:${props.profile.username.toLowerCase()}`, () =>
      api.userAchievements(props.profile.username, useRequestFetch()).catch(() => null),
    )
  : undefined
const userCollections = collectionsEnabled.value
  ? await useAsyncData(`profile-collections:${props.profile.username.toLowerCase()}`, () =>
      api.userCollections(props.profile.username, useRequestFetch()).catch(() => ({ items: [] })),
    )
  : undefined
const follow =
  followsEnabled.value && !props.own
    ? await useAsyncData(`follow-state:${props.profile.username.toLowerCase()}`, () =>
        api.followState(props.profile.username, useRequestFetch()).catch(() => ({ following: false, followers: 0 })),
      )
    : undefined
const following = ref(follow?.data.value?.following ?? false)
const followers = ref(follow?.data.value?.followers ?? 0)
const followBusy = ref(false)
async function toggleFollow() {
  if (!me.value) {
    await navigateTo({ path: localePath('/signin'), query: { redirect: route.fullPath } })
    return
  }
  if (followBusy.value) return
  followBusy.value = true
  try {
    const next = following.value
      ? await api.unfollowUser(props.profile.username)
      : await api.followUser(props.profile.username)
    following.value = next.following
    followers.value = next.followers
  } catch (thrown) {
    failed.value = errorMessageKey(thrown)
  } finally {
    followBusy.value = false
  }
}
// The banner (T-57z): one of its public captures; the member removes theirs here, chooses it in My captures
const cover = ref(props.profile.coverPhotoId)
const busy = ref(false)
const failed = ref<string>()
async function removeCover() {
  busy.value = true
  try {
    await api.updateMe({ coverPhotoId: null })
    cover.value = null
  } catch (thrown) {
    failed.value = errorMessageKey(thrown)
  } finally {
    busy.value = false
  }
}
const since = computed(() =>
  new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(props.profile.memberSince),
  ),
)
</script>

<template>
  <div class="profile">
    <div class="banner">
      <UiWowImage
        v-if="cover"
        :photo-id="cover"
        alt=""
        :width="1920"
        :height="1080"
        sizes="100vw"
        priority
        class="cover"
      />
      <UiButton v-if="own && cover" variant="secondary" class="cover-action" :disabled="busy" @click="removeCover">{{
        t('profile.cover.remove')
      }}</UiButton>
      <p v-else-if="own" class="cover-action hint">{{ t('profile.cover.hint') }}</p>
      <p v-if="failed" class="cover-action error" role="alert">{{ t(failed) }}</p>
    </div>
    <section class="identity" aria-labelledby="profile-name">
      <UiAvatar :src="profile.avatarUrl" :name="profile.username" size="lg" />
      <div class="about">
        <h1 id="profile-name" class="name">{{ profile.username }}</h1>
        <p v-if="profile.bio" class="bio">{{ profile.bio }}</p>
        <p class="since">{{ t('profile.memberSince', { date: since }) }}</p>
        <p v-if="followsEnabled && shownCount(followers)" class="followers">
          {{ t('follow.followers', { count: followers }, followers) }}
        </p>
        <p v-if="achievementsEnabled && userAchievements?.data.value" class="followers">
          {{
            t('achievements.profileSummary', {
              points: userAchievements.data.value.totalPoints,
              count: userAchievements.data.value.unlockedCount,
            })
          }}
        </p>
        <SocialLinks :links="profile.socialLinks" />
      </div>
      <div v-if="own" class="own-links">
        <UiButton v-if="me?.role === 'admin' || me?.role === 'moderator'" :to="localePath('/admin')" variant="primary">
          {{ t('admin.title') }}
        </UiButton>
        <UiButton :to="localePath('/my-captures')" variant="secondary">{{ t('captures.title') }}</UiButton>
        <UiButton :to="localePath('/settings')" variant="secondary">{{ t('profile.settings') }}</UiButton>
      </div>
      <div v-else class="actions">
        <UiButton
          v-if="followsEnabled"
          :variant="following ? 'secondary' : 'primary'"
          :aria-pressed="following"
          :disabled="followBusy"
          @click="toggleFollow"
        >
          {{ following ? t('follow.following') : t('follow.follow') }}
        </UiButton>
        <ReportButton target-type="profile" :target-id="profile.id" variant="secondary" />
      </div>
    </section>
    <section class="captures" aria-labelledby="profile-captures">
      <div
        v-if="own || collectionsEnabled || achievementsEnabled"
        role="tablist"
        :aria-label="t('profile.tabsLabel')"
        class="tabs"
      >
        <button
          id="profile-captures"
          type="button"
          role="tab"
          :aria-selected="tab === 'captures'"
          class="tab"
          :class="{ active: tab === 'captures' }"
          @click="tab = 'captures'"
        >
          {{ t('profile.captures') }}
        </button>
        <button
          v-if="own"
          type="button"
          role="tab"
          :aria-selected="tab === 'liked'"
          class="tab"
          :class="{ active: tab === 'liked' }"
          @click="tab = 'liked'"
        >
          {{ t('profile.liked') }}
        </button>
        <button
          v-if="collectionsEnabled"
          type="button"
          role="tab"
          :aria-selected="tab === 'collections'"
          class="tab"
          :class="{ active: tab === 'collections' }"
          @click="tab = 'collections'"
        >
          {{ t('collections.title') }}
        </button>
        <button
          v-if="achievementsEnabled"
          type="button"
          role="tab"
          :aria-selected="tab === 'achievements'"
          class="tab"
          :class="{ active: tab === 'achievements' }"
          @click="tab = 'achievements'"
        >
          {{ t('achievements.title') }}
        </button>
      </div>
      <h2 v-else id="profile-captures" class="section-title">{{ t('profile.captures') }}</h2>
      <template v-if="tab === 'captures'">
        <GalleryGrid
          v-if="feed.captures.value.length"
          :captures="feed.captures.value"
          :label="t('profile.captures')"
          :done="feed.done.value"
          :loading="feed.loading.value"
          :error="feed.error.value && t(feed.error.value)"
          :progress="own"
          @more="feed.loadMore"
        />
        <UiEmptyState
          v-else
          :title="own ? t('profile.emptyOwn') : t('profile.empty')"
          :description="own ? t('profile.emptyOwnText') : undefined"
          :heading-level="3"
        >
          <!-- 07 § États vides: the CTA Upload on one's own profile -->
          <template v-if="own" #action>
            <UiButton :to="localePath('/upload')">{{ t('gallery.upload') }}</UiButton>
          </template>
        </UiEmptyState>
      </template>
      <template v-else-if="liked">
        <GalleryGrid
          v-if="liked.captures.value.length"
          :captures="liked.captures.value"
          :label="t('profile.liked')"
          :done="liked.done.value"
          :loading="liked.loading.value"
          :error="liked.error.value && t(liked.error.value)"
          @more="liked.loadMore"
        />
        <UiEmptyState v-else :title="t('profile.emptyLiked')" :heading-level="3" />
      </template>
      <template v-else-if="tab === 'collections' && collectionsEnabled">
        <ul v-if="userCollections?.data.value?.items.length" class="collections-grid">
          <li v-for="col in userCollections.data.value.items" :key="col.id" class="collection-card">
            <NuxtLink :to="localePath(`/collections/${col.id}`)" class="collection-link">
              <span class="collection-name">{{ col.name }}</span>
              <span class="collection-meta">
                {{ t('collections.count', { count: col.photoCount }, col.photoCount) }}
                <template v-if="own">
                  · {{ col.isPublic ? t('collections.publicBadge') : t('collections.privateBadge') }}
                </template>
              </span>
            </NuxtLink>
          </li>
        </ul>
        <UiEmptyState v-else :title="t('collections.empty')" :heading-level="3" />
      </template>
      <template v-else-if="tab === 'achievements' && achievementsEnabled">
        <div class="achievements-panel">
          <ul v-if="userAchievements?.data.value?.items.some((i) => i.unlocked)" class="collections-grid">
            <li
              v-for="item in userAchievements.data.value.items.filter((i) => i.unlocked)"
              :key="item.key"
              class="collection-card"
            >
              <span class="collection-name">{{ t(`achievements.items.${item.key}.title`) }}</span>
              <span class="collection-meta">
                {{ item.points }} {{ t('achievements.pts') }} · {{ t(`achievements.items.${item.key}.desc`) }}
              </span>
            </li>
          </ul>
          <UiEmptyState v-else :title="t('achievements.empty')" :heading-level="3" />
          <p class="achievements-all">
            <NuxtLink :to="localePath('/achievements')">{{ t('achievements.viewAll') }}</NuxtLink>
          </p>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.own-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.profile {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  padding-bottom: var(--space-8);
}

.banner {
  position: relative;
  overflow: hidden;
  height: 160px;
  border-bottom: var(--border-width) solid var(--color-border-subtle);
  background: linear-gradient(180deg, var(--color-surface) 0%, var(--color-surface-raised) 100%);
}

/* T-57z: the chosen capture fills the banner */
.cover {
  height: 100%;
  object-fit: cover;
}

/* Bottom right of the banner, beside the avatar that overlaps its bottom left */
.cover-action {
  position: absolute;
  right: var(--space-3);
  bottom: var(--space-3);
}

.hint,
.error {
  max-width: 55%;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  text-align: right;
}

.error {
  bottom: calc(var(--space-4) + var(--control-md));
  color: var(--color-danger);
}

/* Over the banner it overlaps, positioned like it (T-57z) */
.identity {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4) var(--space-6);
  align-items: flex-end;
  position: relative;
  margin-top: calc(-1 * var(--space-8) - var(--space-6));
  padding: 0 var(--space-4);
}

.about {
  display: flex;
  flex: 1 1 240px;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.name {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
  overflow-wrap: anywhere;
}

.bio {
  margin: 0;
  color: var(--color-text-soft);
  overflow-wrap: anywhere;
}

.since,
.followers {
  margin: 0;
  color: var(--color-text-faint);
  font-size: var(--text-sm);
}

.actions,
.own-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.captures {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: 0 var(--space-4);
}

.section-title {
  margin: 0;
  padding-bottom: var(--space-2);
  border-bottom: var(--border-width) solid var(--color-border-subtle);
  font-family: var(--font-display);
  font-size: var(--text-xl);
}

.tabs {
  display: flex;
  gap: var(--space-4);
  border-bottom: var(--border-width) solid var(--color-border-subtle);
}

.tab {
  min-height: var(--control-md);
  padding: var(--space-2) 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--color-text-muted);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  cursor: pointer;
}

.tab.active {
  border-bottom-color: var(--color-gold);
  color: var(--color-text);
}

.collections-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.collection-link {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: inherit;
  text-decoration: none;
}

.collection-name {
  font-weight: 600;
}

.collection-meta {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
</style>
