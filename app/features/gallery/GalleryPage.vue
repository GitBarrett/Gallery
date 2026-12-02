<script setup lang="ts">
// The gallery (US-20, Category mockup): Explore shows the published captures of every version, `/v/{version}` the
// ones of a version (Q107: the version, declared by the author, is a filter). Rendered by the server, with the filters
// in the URL (US-20.3: shared links and the back button give the same grid). An unknown or archived version is the
// 404 page (US-20.4); a version without capture invites to upload (US-70.5). The counts of the banner and the
// popular tags of the mockup are left out (Q83).
import { readFilters, writeFilters, type GalleryFilters as Filters } from './filters'
import GalleryFilterFields from './GalleryFilterFields.vue'
import GalleryFilters from './GalleryFilters.vue'
import GalleryGrid from './GalleryGrid.vue'
import { useGalleryFeed } from './useGalleryFeed'
import { useGameVersions } from './useGameVersions'
import VersionNav from './VersionNav.vue'

const props = defineProps<{ slug?: string }>()
const route = useRoute()
const { t, locale } = useI18n()
const localePath = useLocalePath()
const versions = await useGameVersions()
const nameOf = (v: { nameEn: string; nameFr: string }) => (locale.value === 'fr' ? v.nameFr : v.nameEn)
const current = props.slug ? versions.value.find((v) => v.slug === props.slug) : undefined
const filters = computed(() => readFilters(route.query))
// A sort narrows nothing: an empty version keeps its « Be the first » whatever the sort
const filtered = computed(() => Boolean(filters.value.zone || filters.value.timeOfDay || filters.value.minQuality))
const feed = await useGalleryFeed(props.slug, filters)
// Each change is a new entry of the history, so the back button returns to the previous filters
const change = (next: Filters) => navigateTo({ query: writeFilters(next) })
// The zone of the URL is a slug: its name is read on the captures it filters
const zoneName = computed(() => {
  const zone = feed.captures.value.find((c) => c.zone?.slug === filters.value.zone)?.zone
  return zone ? nameOf(zone) : undefined
})
if ((props.slug && !current) || !feed.found.value)
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
if (feed.failed.value) throw createError({ statusCode: 500, statusMessage: 'Gallery unavailable', fatal: true })
const name = computed(() => (current ? nameOf(current) : t('gallery.allVersions')))
const gridLabel = computed(() => (current ? t('gallery.title', { version: name.value }) : t('gallery.allTitle')))
// The canonical URL leaves the filters out: one page per version, one for Explore, for robots
usePageHead({
  title: () => gridLabel.value,
  description: () => (current ? t('gallery.description', { version: name.value }) : t('gallery.allDescription')),
  path: () => (props.slug ? `/v/${props.slug}` : '/explore'),
})
</script>

<template>
  <div class="plp">
    <section class="banner" aria-labelledby="plp-title">
      <nav :aria-label="t('gallery.breadcrumb')" class="breadcrumb">
        <NuxtLink :to="localePath('/')">{{ t('gallery.home') }}</NuxtLink>
        <span aria-hidden="true"> / </span>
        <template v-if="current">
          <NuxtLink :to="localePath('/explore')">{{ t('gallery.allVersions') }}</NuxtLink>
          <span aria-hidden="true"> / </span>
        </template>
        <span aria-current="page">{{ name }}</span>
      </nav>
      <h1 id="plp-title" class="title">{{ current ? name : t('gallery.allTitle') }}</h1>
      <VersionNav :versions="versions" :current="slug ?? null" />
    </section>
    <GalleryFilters v-slot="{ thresholds }">
      <GalleryFilterFields :filters="filters" :zone-name="zoneName" :thresholds="thresholds" @change="change" />
    </GalleryFilters>
    <p v-if="feed.failed.value" class="error" role="alert">{{ t('errors.INTERNAL') }}</p>
    <GalleryGrid
      v-else-if="feed.captures.value.length"
      :captures="feed.captures.value"
      :label="gridLabel"
      :done="feed.done.value"
      :loading="feed.loading.value"
      :error="feed.error.value && t(feed.error.value)"
      @more="feed.loadMore"
    />
    <UiEmptyState v-else-if="filtered" :title="t('gallery.filters.noMatch')">
      <template #action>
        <UiButton variant="secondary" @click="change({})">{{ t('gallery.filters.clear') }}</UiButton>
      </template>
    </UiEmptyState>
    <UiEmptyState
      v-else
      :title="current ? t('gallery.emptyTitle', { version: name }) : t('gallery.emptyAllTitle')"
      :description="current ? t('gallery.emptyText') : t('gallery.emptyAllText')"
    >
      <template #action>
        <UiButton :to="localePath('/upload')">{{ t('gallery.upload') }}</UiButton>
      </template>
    </UiEmptyState>
  </div>
</template>

<style scoped>
.plp {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  padding: var(--space-4) var(--space-4) var(--space-8);
}

.banner {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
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

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.error {
  margin: 0;
  color: var(--color-danger);
}
</style>
