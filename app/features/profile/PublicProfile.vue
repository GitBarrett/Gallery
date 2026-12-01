<script setup lang="ts">
// Public profile (US-05.3, Profile mockup): avatar, username, bio, membership date, then the public captures, newest
// first (on one's own profile, the progress of each towards its next tier, 07 § Qualité). The avatar is the initial
// when the member has none; statistics and the Follow / Share buttons come with the follows (v1.x). The member's own
// profile leads to « My captures » and the settings (sign-out).
import type { ProfileResponse } from '~~/shared/contracts/auth'
import GalleryGrid from '~/features/gallery/GalleryGrid.vue'
import ReportButton from '~/features/moderation/ReportButton.vue'
import SocialLinks from './SocialLinks.vue'
import { useProfileCaptures } from './useProfileCaptures'

const props = defineProps<{ profile: ProfileResponse; own: boolean }>()
const feed = await useProfileCaptures(props.profile.username)
const { t, locale } = useI18n()
const localePath = useLocalePath()
const since = computed(() =>
  new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(props.profile.memberSince),
  ),
)
</script>

<template>
  <div class="profile">
    <div class="banner" aria-hidden="true"></div>
    <section class="identity" aria-labelledby="profile-name">
      <UiAvatar :src="profile.avatarUrl" :name="profile.username" size="lg" />
      <div class="about">
        <h1 id="profile-name" class="name">{{ profile.username }}</h1>
        <p v-if="profile.bio" class="bio">{{ profile.bio }}</p>
        <p class="since">{{ t('profile.memberSince', { date: since }) }}</p>
        <SocialLinks :links="profile.socialLinks" />
      </div>
      <div v-if="own" class="own-links">
        <UiButton :to="localePath('/my-captures')" variant="secondary">{{ t('captures.title') }}</UiButton>
        <UiButton :to="localePath('/settings')" variant="secondary">{{ t('profile.settings') }}</UiButton>
      </div>
      <ReportButton v-else target-type="profile" :target-id="profile.id" variant="secondary" />
    </section>
    <section class="captures" aria-labelledby="profile-captures">
      <h2 id="profile-captures" class="section-title">{{ t('profile.captures') }}</h2>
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
  height: 160px;
  border-bottom: var(--border-width) solid var(--color-border-subtle);
  background: linear-gradient(180deg, var(--color-surface) 0%, var(--color-surface-raised) 100%);
}

.identity {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4) var(--space-6);
  align-items: flex-end;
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

.since {
  margin: 0;
  color: var(--color-text-faint);
  font-size: var(--text-sm);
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
</style>
