import { api } from '~/services/api'

/** Active open contest for the home QuestBanner when features.contests is enabled (US-24.3, T-64). */
export async function useOpenContest() {
  const flags = useFeatureFlags()
  const { locale } = useI18n()
  const { me } = await useMe()
  const fetch = useRequestFetch()
  const { data } = flags.value.contests
    ? await useAsyncData('home-open-contest', () => api.contests(fetch).catch(() => ({ items: [] })))
    : { data: ref<{ items: Awaited<ReturnType<typeof api.contests>>['items'] }>({ items: [] }) }

  const openContest = computed(() => (flags.value.contests ? data.value?.items.find((c) => c.status === 'open') : null))
  const eligibility =
    me.value && openContest.value
      ? await useAsyncData(`home-contest-eligibility:${openContest.value.slug}`, () =>
          api.contestEligibility(openContest.value!.slug, fetch).catch(() => null),
        )
      : undefined

  return computed(() => {
    const open = openContest.value
    if (!open) return null
    return {
      slug: open.slug,
      title: locale.value === 'fr' ? open.titleFr : open.titleEn,
      text: locale.value === 'fr' ? open.descriptionFr : open.descriptionEn,
      hasEntry: Boolean(eligibility?.data.value?.hasActiveEntry),
    }
  })
}
