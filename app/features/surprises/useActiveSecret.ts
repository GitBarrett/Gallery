import { api } from '~/services/api'
// The active secret quest (US-81.1, T-74a), read by the footer star and the terminal. Nothing is fetched while
// features.secrets is off; both readers share one request through the key.
export function useActiveSecret() {
  const flags = useFeatureFlags()
  // watch: the flags arrive after the first render, so the request is sent once they say the feature is on
  const { data } = useAsyncData(
    'secrets:active',
    () => (flags.value.secrets ? api.activeSecret() : Promise.resolve({ quest: null })),
    { default: () => ({ quest: null }), watch: [() => flags.value.secrets] },
  )
  return computed(() => (flags.value.secrets ? (data.value?.quest ?? null) : null))
}
