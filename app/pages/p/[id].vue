<script setup lang="ts">
// Photo page /p/{id} (US-25.1, Photo mockup), rendered by the server: the image, its quality badge (US-71.2), its
// details as an item of the game, the author and the tags, the previous / next captures of the version (buttons,
// swipe, arrow keys: US-67.2) and the « More from » block (US-70.1, US-70.2); Open Graph, Twitter Card, canonical,
// hreflang and ImageObject for robots. A capture that is not public is the 404 page. The actions (the like,
// US-30, the download, US-23, the share, US-32), sticky at the bottom below 768 px (07 § Responsive); the comments
// (US-31) under the image, after the details and « More from » on a phone (T-57u). A click on the image, or its
// button, shows it in full screen (T-57v).
import DownloadButton from '~/features/photo/DownloadButton.vue'
import LikeButton from '~/features/photo/LikeButton.vue'
import ReportButton from '~/features/moderation/ReportButton.vue'
import PhotoDetails from '~/features/photo/PhotoDetails.vue'
import PhotoFullscreen from '~/features/photo/PhotoFullscreen.vue'
import PhotoNav from '~/features/photo/PhotoNav.vue'
import QualityBadgeTip from '~/features/photo/QualityBadgeTip.vue'
import PhotoComments from '~/features/photo/PhotoComments.vue'
import RelatedBlock from '~/features/photo/RelatedBlock.vue'
import ShareButton from '~/features/photo/ShareButton.vue'
import AdSlot from '~/features/ads/AdSlot.vue'
import AddToCollection from '~/features/social/AddToCollection.vue'
import { useContestWinner } from '~/features/contests/useContestWinner'
import { usePhoto } from '~/features/photo/usePhoto'
import { usePhotoHead } from '~/features/photo/usePhotoHead'
import { usePhotoNavigation } from '~/features/photo/usePhotoNavigation'
import { useRelated } from '~/features/photo/useRelated'
import type { PhotoResponse } from '~~/shared/contracts/photos'
import { shownCount } from '~~/shared/domain/counters'

definePageMeta({ key: (route) => route.path })
const route = useRoute()
const { t, n, locale } = useI18n()
const { me } = await useMe()
const settings = usePublicSettings()
const collectionsEnabled = computed(() => settings.value?.features.collections ?? false)
const contestsEnabled = computed(() => settings.value?.features.contests ?? false)
const localePath = useLocalePath()
const id = String(route.params.id)
const [found, related] = await Promise.all([usePhoto(id), useRelated(id)])
if (!found.value) throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
const photo = computed(() => found.value as PhotoResponse)
const alt = usePhotoHead(photo)
const figure = ref<HTMLElement>()
const fullscreen = useTemplateRef<InstanceType<typeof PhotoFullscreen>>('fullscreen')
usePhotoNavigation(figure, related)
const version = computed(() => (locale.value === 'fr' ? photo.value.version.nameFr : photo.value.version.nameEn))
const winnerContest = contestsEnabled.value ? await useContestWinner(id) : undefined
const winnerTitle = computed(() =>
  winnerContest?.data.value
    ? locale.value === 'fr'
      ? winnerContest.data.value.titleFr
      : winnerContest.data.value.titleEn
    : '',
)
</script>

<template>
  <article class="pdp" aria-labelledby="pdp-title">
    <nav :aria-label="t('gallery.breadcrumb')" class="breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('gallery.home') }}</NuxtLink>
      <span aria-hidden="true">/</span>
      <NuxtLink :to="localePath(`/v/${photo.version.slug}`)">{{ version }}</NuxtLink>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{{ photo.title }}</span>
    </nav>
    <div class="layout">
      <figure ref="figure" class="figure" :class="photo.quality">
        <UiWowImage
          :photo-id="photo.id"
          :alt="alt"
          :width="photo.width"
          :height="photo.height"
          priority
          sizes="(width >= 1024px) 66vw, 100vw"
          class="zoomable"
          @click="fullscreen?.open()"
        />
        <QualityBadgeTip :quality="photo.quality" :likes="photo.likes" class="badge" />
        <PhotoNav v-if="related" :prev="related.prev" :next="related.next" class="nav" />
        <PhotoFullscreen
          ref="fullscreen"
          :photo-id="photo.id"
          :alt="alt"
          :width="photo.width"
          :height="photo.height"
          class="full"
        />
      </figure>
      <aside class="aside">
        <h1 id="pdp-title" class="visually-hidden">{{ photo.title }}</h1>
        <NuxtLink
          v-if="winnerContest?.data.value"
          :to="localePath(`/contests/${winnerContest.data.value.slug}`)"
          class="winner-banner"
        >
          {{ t('contests.winnerBanner', { title: winnerTitle }) }}
        </NuxtLink>
        <div class="actions">
          <DownloadButton :photo-id="photo.id" :bytes="photo.bytes" class="download" />
          <LikeButton :photo-id="photo.id" :likes="photo.likes" :author="photo.author.username" />
          <AddToCollection v-if="collectionsEnabled && me" :photo-id="photo.id" />
          <ShareButton :photo-id="photo.id" :title="photo.title" />
          <ReportButton target-type="photo" :target-id="photo.id" :own="me?.username === photo.author.username" />
        </div>
        <PhotoDetails :photo="photo" />
        <AdSlot placement="sidebar" class="pdp-ad" />
        <p v-if="photo.description" class="description">{{ photo.description }}</p>
        <!-- T-57al: the author card of the Photo mockup; the Follow button comes with the follows (T-60) -->
        <div class="author">
          <UiAvatar :src="photo.author.avatarUrl" :name="photo.author.username" size="lg" class="author-avatar" />
          <div class="author-text">
            <NuxtLink
              :to="localePath(`/u/${photo.author.username}`)"
              :aria-label="t('photo.by', { author: photo.author.username })"
              class="author-name"
              >{{ photo.author.username }}</NuxtLink
            >
            <p v-if="shownCount(photo.author.captures)" class="author-meta">
              {{ t('photo.authorCaptures', { count: n(photo.author.captures) }) }}
            </p>
          </div>
        </div>
        <ul v-if="photo.tags.length" class="tags" :aria-label="t('photo.tags')">
          <li v-for="tag in photo.tags" :key="tag">
            <NuxtLink :to="localePath({ path: '/search', query: { q: tag } })" class="tag">#{{ tag }}</NuxtLink>
          </li>
        </ul>
        <RelatedBlock v-if="related?.sections.length" :sections="related.sections" :photo="photo" />
      </aside>
      <PhotoComments :photo-id="photo.id" :total="photo.comments" :author="photo.author.username" class="comments" />
    </div>
  </article>
</template>

<style scoped>
.pdp {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4) var(--space-4) var(--space-8);
}

.breadcrumb {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  align-items: center;
  color: var(--color-text-faint);
  font-size: var(--text-sm);
}

/* US-67.5: a touch target of 44 px */
.breadcrumb a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--control-md);
  min-height: var(--control-md);
}

.layout {
  display: grid;
  gap: var(--space-6);
}

@media (width >= 1024px) {
  .layout {
    grid-template-rows: auto 1fr;
    grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
    align-items: start;
  }

  /* The comments under the image (Photo mockup), the details beside both */
  .aside {
    grid-row: 1 / 3;
    grid-column: 2;
  }

  .comments {
    grid-row: 2;
    grid-column: 1;
  }
}

/* No overflow: hidden, which would cut the tooltip of the badge: the image takes the rounded corners itself.
   pan-y: the page still scrolls vertically, a horizontal swipe reaches usePhotoNavigation (US-67.2) */
.figure {
  position: relative;
  margin: 0;
  border: 2px solid var(--quality-poor);
  border-radius: var(--radius-md);
  touch-action: pan-y;
}

/* Its right end leaves the corner to the full screen button */
.nav {
  position: absolute;
  right: calc(2 * var(--space-2) + var(--control-sm));
  bottom: var(--space-2);
  left: var(--space-2);
}

/* Small, in the bottom right corner (asked by Adrien, 05/12/2026) */
.full {
  position: absolute;
  right: var(--space-2);
  bottom: calc(var(--space-2) + (var(--control-md) - var(--control-sm)) / 2); /* centred on the nav buttons */
}

.zoomable {
  cursor: zoom-in;
}

.figure :deep(.wow-image) {
  border-radius: calc(var(--radius-md) - 2px);
}

.figure.uncommon {
  border-color: var(--quality-uncommon);
}

.figure.rare {
  border-color: var(--quality-rare);
}

.figure.epic {
  border-color: var(--quality-epic);
}

.figure.legendary {
  border-color: var(--quality-legendary);
}

.badge {
  position: absolute;
  top: var(--space-2);
  right: var(--space-2);
}

.aside {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

/* The download on a row of its own, above the like, the share and the report */
.download {
  flex-basis: 100%;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: flex-start;
}

/* Above the tab bar on a phone, so the actions stay at hand while reading the details */
@media (width < 768px) {
  .actions {
    position: sticky;
    z-index: var(--z-dropdown);
    bottom: calc(var(--tab-bar-height) + env(safe-area-inset-bottom));
    padding: var(--space-2) 0;
    background: var(--color-bg);
  }
}

.description {
  margin: 0;
  color: var(--color-text-soft);
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.author {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}

.author-avatar {
  width: 56px;
  height: 56px;
  border-width: 2px;
  font-size: var(--text-xl);
}

.author-text {
  min-width: 0;
}

.author-name {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
  color: var(--color-white);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: var(--weight-bold);
  text-decoration: none;
  overflow-wrap: anywhere;
}

.author-meta {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.tag {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-md);
  padding: 0 var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-surface-hover);
  color: var(--color-text-soft);
  font-size: var(--text-sm);
  text-decoration: none;
}

.tag:hover {
  color: var(--color-text);
}

@media (width < 1024px) {
  .pdp-ad {
    display: none;
  }
}
</style>
