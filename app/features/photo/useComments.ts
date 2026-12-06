import type { CommentItem, CommentThread } from '~~/shared/contracts/comments'
import { api, ApiError, errorMessageKey } from '~/services/api'

/**
 * Comments of a photo page (US-31): the first page rendered by the server, the next ones on demand; a comment posted
 * shows at once at the top (US-31.1), a reply at the end of its thread (US-31.8), an edit or a deletion changes the list
 * in place. `count`: the counter shown.
 * `turnstile` becomes true when the server asks a Turnstile token (accounts of less than a day, US-31.5).
 */
export async function useComments(photoId: string, initialCount: number) {
  const fetch = useRequestFetch() // during SSR, forwards the visitor's cookies (Cloudflare Access on previews)
  const track = useAnalytics() // before the await: the Nuxt context is lost after it
  const { data } = await useAsyncData(`comments:${photoId}`, () =>
    api.comments(photoId, undefined, fetch).catch(() => ({ items: [], nextCursor: null })),
  )
  const items = ref<CommentThread[]>([...(data.value?.items ?? [])])
  // Changes a comment, root or reply, wherever it is
  const patch = (id: string, change: (c: CommentItem) => CommentItem) => {
    items.value = items.value.map((t) =>
      t.id === id
        ? { ...t, ...change(t) }
        : t.replies.some((r) => r.id === id)
          ? { ...t, replies: t.replies.map((r) => (r.id === id ? change(r) : r)) }
          : t,
    )
  }
  const next = ref(data.value?.nextCursor ?? null)
  // The photo answer is cached a minute, the list never: a complete list is the exact count
  const count = ref(next.value ? Math.max(initialCount, items.value.length) : items.value.length)
  const busy = ref(false)
  const turnstile = ref(false)
  /** i18n key of the last error, translated by the section. */
  const error = ref<string>()

  async function run<T>(work: () => Promise<T>): Promise<T | undefined> {
    busy.value = true
    error.value = undefined
    try {
      return await work()
    } catch (thrown) {
      const field = thrown instanceof ApiError ? thrown.details?.field : undefined
      if (field === 'turnstileToken') turnstile.value = true
      if (field === 'turnstileToken') error.value = 'comments.errors.turnstile'
      else
        error.value =
          thrown instanceof ApiError && field === 'body'
            ? `comments.errors.${thrown.details?.reason}`
            : errorMessageKey(thrown)
    } finally {
      busy.value = false
    }
  }

  const post = (body: string, turnstileToken?: string, parentId?: string) =>
    run(async () => {
      const comment = await api.postComment(photoId, {
        body,
        ...(turnstileToken ? { turnstileToken } : {}),
        ...(parentId ? { parentId } : {}),
      })
      items.value = comment.parentId
        ? items.value.map((t) => (t.id === comment.parentId ? { ...t, replies: [...t.replies, comment] } : t))
        : [{ ...comment, replies: [] }, ...items.value]
      count.value++
      turnstile.value = false
      track('comment_posted', { reply: Boolean(parentId) })
      return comment
    })

  const edit = (id: string, body: string) =>
    run(async () => {
      const edited = await api.editComment(id, body)
      patch(id, (c) => ({ ...c, ...edited }))
      return edited
    })

  const remove = (id: string) =>
    run(async () => {
      await api.deleteComment(id)
      // As the server (Q117): a root with replies stays as [deleted]; a deleted root goes with its last reply
      items.value = items.value.flatMap((t) => {
        if (t.id === id) return t.replies.length ? [{ ...t, deleted: true, body: '', author: null }] : []
        const replies = t.replies.filter((r) => r.id !== id)
        return t.deleted && !replies.length ? [] : [{ ...t, replies }]
      })
      count.value--
      return true
    })

  // Like or unlike (T-57x): the counter of the server replaces the one shown
  const toggleLike = (comment: CommentItem) =>
    run(async () => {
      const { liked, likes } = await api.likeComment(comment.id, !comment.liked)
      patch(comment.id, (c) => ({ ...c, liked, likes }))
    })

  const loadMore = () =>
    run(async () => {
      if (!next.value) return
      const page = await api.comments(photoId, next.value)
      items.value = [...items.value, ...page.items]
      next.value = page.nextCursor
    })

  return {
    items,
    count,
    done: computed(() => !next.value),
    busy,
    turnstile,
    error,
    post,
    edit,
    remove,
    toggleLike,
    loadMore,
  }
}
