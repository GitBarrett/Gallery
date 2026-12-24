<script setup lang="ts">
// « Capture of the week » of the home (US-70.4, Main mockup): full-width showcase with the 16:9 capture on the left
// and the WoW item-style metadata panel, author card, and action buttons on the right. No block when there is none
// (the page leaves it out).
import type { HomeResponse } from '~~/shared/contracts/photos'
import DownloadButton from '~/features/photo/DownloadButton.vue'
import LikeButton from '~/features/photo/LikeButton.vue'
import ShareButton from '~/features/photo/ShareButton.vue'

const props = defineProps<{ week: NonNullable<HomeResponse['week']> }>()
const { t, locale, n } = useI18n()
const localePath = useLocalePath()

const capture = computed(() => props.week.capture)
const details = computed(() => props.week.details)
const photoHref = computed(() => localePath(`/p/${capture.value.id}`))
const authorHref = computed(() => localePath(`/u/${capture.value.author.username}`))
const named = (v: { nameEn: string; nameFr: string }) => (locale.value === 'fr' ? v.nameFr : v.nameEn)

const zoneName = computed(() => (capture.value.zone ? named(capture.value.zone) : null))
const versionName = computed(() => (details.value?.version ? named(details.value.version) : null))
const graphics = computed(() => details.value?.graphicsSettings?.replace(/^(\d+)\/10$/, '$1 / 10') ?? null)
const quote = computed(() => details.value?.caption || details.value?.description || null)
const sizeMb = computed(() =>
  details.value?.bytes ? n(details.value.bytes / 1_000_000, { maximumFractionDigits: 1 }) : null,
)
const formattedDate = computed(() =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(capture.value.publishedAt),
  ),
)
</script>

<template>
  <section class="week" aria-labelledby="week-title" :style="{ '--tier': `var(--quality-${capture.quality})` }">
    <div class="heading">
      <p class="reason">{{ t(`home.week.${week.reason}`) }}</p>
      <h2 id="week-title" class="title">{{ t('home.week.title') }}</h2>
    </div>

    <div class="layout">
      <NuxtLink :to="photoHref" class="media">
        <UiWowImage
          :photo-id="capture.id"
          :width="capture.width"
          :height="capture.height"
          :alt="capture.title"
          sizes="(max-width: 960px) 100vw, 72vw"
          class="image"
        />
        <span class="badge">
          <UiQualityBadge :quality="capture.quality" :label="t(`quality.${capture.quality}`)" />
        </span>
        <span class="hint">
          {{ t('home.week.fullscreenHint', { width: capture.width, height: capture.height }) }}
        </span>
      </NuxtLink>

      <aside class="panel">
        <div class="tooltip">
          <NuxtLink :to="photoHref" class="card-title">{{ capture.title }}</NuxtLink>
          <p class="subhead">
            <span class="subhead-tier">{{ t(`quality.${capture.quality}`) }}</span>
            <span v-if="versionName"> · {{ versionName }}</span>
          </p>

          <dl v-if="zoneName || details?.inGameTime || graphics || details?.characterName" class="meta">
            <div v-if="zoneName" class="row">
              <dt>{{ t('home.week.zone') }}</dt>
              <dd>{{ zoneName }}</dd>
            </div>
            <div v-if="details?.inGameTime" class="row">
              <dt>{{ t('home.week.inGameTime') }}</dt>
              <dd>{{ details.inGameTime }}</dd>
            </div>
            <div v-if="graphics" class="row">
              <dt>{{ t('home.week.settings') }}</dt>
              <dd>{{ graphics }}</dd>
            </div>
            <div v-if="details?.characterName" class="row">
              <dt>{{ t('home.week.character') }}</dt>
              <dd>{{ details.characterName }}</dd>
            </div>
          </dl>

          <p v-if="sizeMb" class="use">
            {{ t('home.week.useDownload', { width: capture.width, height: capture.height, size: sizeMb }) }}
          </p>

          <p v-if="quote" class="caption">“{{ quote }}”</p>

          <div class="stats">
            <span>{{ t('home.week.likes', capture.likes) }}</span>
            <span v-if="details?.downloads">{{ t('home.week.downloads', details.downloads) }}</span>
            <span>{{ formattedDate }}</span>
          </div>
        </div>

        <NuxtLink :to="authorHref" class="author-card">
          <UiAvatar :name="capture.author.username" :src="details?.avatarUrl ?? null" size="sm" />
          <span class="author-name">{{ capture.author.username }}</span>
        </NuxtLink>

        <div v-if="details" class="actions">
          <LikeButton :photo-id="capture.id" :likes="capture.likes" :author="capture.author.username" compact />
          <DownloadButton :photo-id="capture.id" :bytes="details.bytes" compact />
          <ShareButton :photo-id="capture.id" :title="capture.title" compact />
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.week {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.heading {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.reason,
.title {
  margin: 0;
}

.reason {
  color: var(--color-accent);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}

.title {
  font-family: var(--font-display);
  font-size: var(--text-2xl);
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(300px, 340px);
  gap: var(--space-4);
  align-items: stretch;
}

.media {
  position: relative;
  display: block;
  overflow: hidden;
  border: var(--border-width) solid var(--tier);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  aspect-ratio: 16 / 9;
  height: 100%;
  min-height: 0;
}

.media :deep(.wow-image) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.badge {
  position: absolute;
  top: var(--space-3);
  left: var(--space-3);
}

.hint {
  position: absolute;
  bottom: var(--space-3);
  left: var(--space-3);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-tooltip-bg);
  color: var(--color-white);
  font-size: var(--text-xs);
}

.panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  height: 100%;
}

.tooltip {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-4);
  border: var(--border-width) solid var(--tier);
  border-radius: var(--radius-md);
  background: var(--color-tooltip-bg);
  box-shadow: var(--shadow-tooltip);
}

.card-title {
  color: var(--tier);
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  text-decoration: none;
}

.card-title:hover {
  text-decoration: underline;
}

.subhead {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  align-items: center;
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}

.subhead-tier {
  color: var(--tier);
  font-weight: var(--weight-semibold);
}

.meta {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding-top: var(--space-2);
  border-top: var(--border-width) solid var(--color-border-subtle);
  font-size: var(--text-sm);
}

.row {
  display: flex;
  gap: var(--space-3);
  justify-content: space-between;
}

.row dt {
  color: var(--color-text-muted);
}

.row dd {
  margin: 0;
  color: var(--color-white);
  text-align: right;
}

.use {
  margin: 0;
  color: var(--quality-uncommon);
  font-size: var(--text-sm);
}

.caption {
  margin: 0;
  color: var(--color-tooltip-caption);
  font-size: var(--text-sm);
  font-style: italic;
}

.stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-3);
  padding-top: var(--space-2);
  border-top: var(--border-width) solid var(--color-border-subtle);
  color: var(--color-text-muted);
  font-size: var(--text-xs);
}

.author-card {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  color: var(--color-text);
  font-weight: var(--weight-semibold);
  text-decoration: none;
}

.author-card:hover {
  border-color: var(--color-border);
}

.actions {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: var(--space-2);
  align-items: center;
}

.actions :deep(.button) {
  padding-inline: var(--space-3);
  font-size: var(--text-sm);
  white-space: nowrap;
}

@media (width <= 960px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
