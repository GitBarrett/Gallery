import { api } from '~/services/api'

/** Reads winning contest info for a capture (US-45.3, T-64d). */
export function useContestWinner(photoId: string) {
  const fetch = useRequestFetch()
  return useAsyncData(`contest-winner:${photoId}`, () =>
    api
      .contestWinner(photoId, fetch)
      .then((r) => r.contest)
      .catch(() => null),
  )
}
