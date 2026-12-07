import { api } from '~/services/api'

/** Active open contest for the home QuestBanner when features.contests is enabled (US-24.3, T-64). */
export async function useOpenContest() {
  const flags = useFeatureFlags()
  const { locale } = useI18n()
  const fetch = useRequestFetch()
  const { data } = flags.value.contests
    ? await useAsyncData('home-open-contest', () => api.contests(fetch).catch(() => ({ items: [] })))
    : { data: ref<{ items: Awaited<ReturnType<typeof api.contests>>['items'] }>({ items: [] }) }

  return computed(() => {
    if (!flags.value.contests) return null
    const open = data.value?.items.find((c) => c.status === 'open')
    if (!open) return null
    return {
      slug: open.slug,
      title: locale.value === 'fr' ? open.titleFr : open.titleEn,
      text: locale.value === 'fr' ? open.descriptionFr : open.descriptionEn,
    }
  })
}
