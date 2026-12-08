<script setup lang="ts">
// Following feed (US-33.1, US-33.3, v1.x, T-60): newest public captures from followed photographers, or up to 6
// suggested photographers when the member follows nobody (or their followed photographers have no public captures).
import type { GridCapture } from '~/features/gallery/useGalleryFeed'
import GalleryGrid from '~/features/gallery/GalleryGrid.vue'
import { api, errorMessageKey } from '~/services/api'

const { t } = useI18n()
const localePath = useLocalePath()
const fetch = useRequestFetch()
const { data } = await useAsyncData('following-feed', () => api.followingFeed(undefined, fetch))
const more = ref<GridCapture[]>([])
const next = ref(data.value?.nextCursor ?? null)
const loading = ref(false)
const error = ref<string>()
const followed = reactive<Record<string, boolean>>({})
const busyUser = ref<string>()

const captures = computed(() => [...(data.value?.items ?? []), ...more.value])
const suggestions = computed(() => data.value?.suggestions ?? [])

async function loadMore() {
  if (!next.value || loading.value) return
  loading.value = true
  error.value = undefined
  try {
    const page = await api.followingFeed(next.value)
    more.value.push(...page.items)
    next.value = page.nextCursor
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    loading.value = false
  }
}

async function toggleSuggestion(username: string) {
  if (busyUser.value) return
  busyUser.value = username
  try {
    const state = followed[username] ? await api.unfollowUser(username) : await api.followUser(username)
    followed[username] = state.following
  } catch (thrown) {
    error.value = errorMessageKey(thrown)
  } finally {
    busyUser.value = undefined
  }
}
</script>

<template>
  <section class="following-page" aria-labelledby="following-title">
    <header class="header">
      <h1 id="following-title" class="title">{{ t('following.title') }}</h1>
      <p class="subtitle">{{ t('following.description') }}</p>
    </header>

    <GalleryGrid
      v-if="captures.length"
      :captures="captures"
      :label="t('following.gridLabel')"
      :done="!next"
      :loading="loading"
      :error="error && t(error)"
      @more="loadMore"
    />

    <div v-else class="empty-block">
      <UiEmptyState :title="t('following.emptyTitle')" :description="t('following.emptyText')">
        <template #action>
          <UiButton :to="localePath('/explore')" variant="secondary">{{ t('following.explore') }}</UiButton>
        </template>
      </UiEmptyState>

      <ul v-if="suggestions.length" class="suggestions">
        <li v-for="person in suggestions" :key="person.username" class="suggestion">
          <NuxtLink :to="localePath(`/u/${person.username}`)" class="person">
            <UiAvatar :src="person.avatarUrl" :name="person.username" size="sm" />
            <span class="person-meta">
              <span class="person-name">{{ person.username }}</span>
              <span class="person-count">
                {{ t('following.capturesCount', { count: person.capturesCount }, person.capturesCount) }}
              </span>
            </span>
          </NuxtLink>
          <UiButton
            :variant="followed[person.username] ? 'secondary' : 'primary'"
            :aria-pressed="Boolean(followed[person.username])"
            :disabled="busyUser === person.username"
            @click="toggleSuggestion(person.username)"
          >
            {{ followed[person.username] ? t('follow.following') : t('follow.follow') }}
          </UiButton>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.following-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.header {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-3xl);
}

.subtitle {
  margin: 0;
  color: var(--color-text-muted);
}

.empty-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.suggestions {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.suggestion {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3);
  border: var(--border-width) solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.person {
  display: flex;
  flex: 1;
  gap: var(--space-3);
  align-items: center;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.person-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.person-name {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.person-count {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
}
</style>
