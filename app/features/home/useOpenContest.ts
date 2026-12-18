import { api } from '~/services/api'

/** Active open contest for the home QuestBanner when features.contests is enabled (US-24.3, T-64). */
export async function useOpenContest() {
  const flags = useFeatureFlags()
  const { locale } = useI18n()
  const mePromise = useMe()
  const fetch = useRequestFetch()
  const { data } = flags.value.contests
    ? await useAsyncData('home-open-contest', async () => {
        const [{ items }, { me }] = await Promise.all([api.contests(fetch).catch(() => ({ items: [] })), mePromise])
        const open = items.find((c) => c.status === 'open') ?? null
        if (!open) return null
        const eligibility = me.value ? await api.contestEligibility(open.slug, fetch).catch(() => null) : null
        return { open, hasEntry: Boolean(eligibility?.hasActiveEntry) }
      })
    : { data: ref(null) }

  return computed(() => {
    if (!flags.value.contests || !data.value) return null
    const { open, hasEntry } = data.value
    return {
      slug: open.slug,
      title: locale.value === 'fr' ? open.titleFr : open.titleEn,
      text: locale.value === 'fr' ? open.descriptionFr : open.descriptionEn,
      hasEntry,
    }
  })
}
