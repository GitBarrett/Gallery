// Shared state of the easter eggs (US-80.3, US-80.5): the logo dance and the AFK mode, read by the header and the
// tab title.
import { seasonalAccessory } from './konami'

export function useEggState() {
  return {
    dancing: useState('eggs-dancing', () => false),
    afk: useState('eggs-afk', () => false),
  }
}

// The seasonal accessory of the logo and the birthday banner (US-80.6): read on mount, so the server and the client
// render the same markup whatever the date and time zone.
export function useSeason() {
  const flags = useFeatureFlags()
  const season = ref<ReturnType<typeof seasonalAccessory>>(null)
  onMounted(() => {
    if (flags.value.easterEggs) season.value = seasonalAccessory()
  })
  return season
}
