// Suggestions of a search field (US-21.3), shared by the /search field and the header's: from 2 characters, the
// zones of the dictionary (in the visitor's language) and the tags that match, as a combobox (arrows, Enter, Escape).
import { api } from '~/services/api'

export type Suggestion = { id: string; kind: 'zone' | 'tag'; label: string }

export function useSuggestions(text: Ref<string>, run: (value: string) => void) {
  const { locale } = useI18n()
  const id = useId()
  const suggestions = ref<Suggestion[]>([])
  const open = ref(false)
  const active = ref(-1)
  let timer: ReturnType<typeof setTimeout> | undefined
  let asked = 0

  async function suggest(typed: string) {
    const turn = ++asked
    const [zones, tags] = await Promise.all([
      api.suggestZones(typed).catch(() => ({ zones: [] })),
      api.suggestTags(typed).catch(() => ({ tags: [] })),
    ])
    if (turn !== asked) return // a later text was typed meanwhile
    suggestions.value = [
      ...zones.zones.slice(0, 5).map((z) => ({
        id: `zone-${z.slug}`,
        kind: 'zone' as const,
        label: locale.value === 'fr' ? z.nameFr : z.nameEn,
      })),
      ...tags.tags.slice(0, 5).map((tag) => ({ id: `tag-${tag}`, kind: 'tag' as const, label: tag })),
    ]
    active.value = -1
    open.value = suggestions.value.length > 0
  }

  function typed() {
    clearTimeout(timer)
    const value = text.value.trim()
    if (value.length < 2) {
      asked++
      open.value = false
      return
    }
    timer = setTimeout(() => suggest(value), 150)
  }

  function pick(value: string) {
    clearTimeout(timer)
    asked++
    open.value = false
    text.value = value
    run(value)
  }

  function move(step: number) {
    if (!suggestions.value.length) return
    open.value = true
    const count = suggestions.value.length
    active.value = (active.value + step + count) % count
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      move(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'Escape') {
      open.value = false
    }
  }

  /** Enter: the highlighted suggestion, otherwise the text typed. */
  function submit() {
    const chosen = open.value ? suggestions.value[active.value] : undefined
    pick(chosen ? chosen.label : text.value)
  }

  const activeId = computed(() =>
    open.value && suggestions.value[active.value] ? `${id}-${suggestions.value[active.value]!.id}` : undefined,
  )
  /** Attributes of the input (combobox) and of its list. */
  const combobox = computed(
    () =>
      ({
        role: 'combobox',
        autocomplete: 'off',
        'aria-autocomplete': 'list',
        'aria-expanded': open.value,
        'aria-controls': `${id}-list`,
        'aria-activedescendant': activeId.value,
      }) as const,
  )

  return { id, suggestions, open, active, combobox, typed, pick, onKey, submit, close: () => (open.value = false) }
}
