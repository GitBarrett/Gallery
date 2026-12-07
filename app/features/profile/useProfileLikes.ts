import { api, errorMessageKey } from '~/services/api'
import type { GridCapture } from '~/features/gallery/useGalleryFeed'

/**
 * Public captures liked by the signed-in member (Q122, T-57ao): own profile "Liked" tab, newest first.
 */
export async function useProfileLikes(username: string) {
  const fetch = useRequestFetch()
  const { data } = await useAsyncData(`profile-likes:${username.toLowerCase()}`, () =>
    api.myLikes(undefined, fetch).catch(() => ({ items: [], nextCursor: null })),
  )
  const more = ref<GridCapture[]>([])
  const next = ref(data.value?.nextCursor ?? null)
  const loading = ref(false)
  const error = ref<string>()

  async function loadMore() {
    if (!next.value || loading.value) return
    loading.value = true
    error.value = undefined
    try {
      const page = await api.myLikes(next.value)
      more.value.push(...page.items)
      next.value = page.nextCursor
    } catch (thrown) {
      error.value = errorMessageKey(thrown)
    } finally {
      loading.value = false
    }
  }

  return {
    captures: computed(() => [...(data.value?.items ?? []), ...more.value]),
    done: computed(() => !next.value),
    loading,
    error,
    loadMore,
  }
}
