// Easter eggs sequence detector, search commands, and seasonal dates (US-80, v1.x, T-72).
export const KONAMI_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
] as const

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== 'string') return false
  const el = target as HTMLElement
  const tag = el.tagName.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

export function createSequenceDetector(sequence: readonly string[], onMatch: () => void) {
  let index = 0
  return (key: string, target: EventTarget | null): boolean => {
    if (isEditableTarget(target)) return false
    const normalized = key.length === 1 ? key.toLowerCase() : key
    if (normalized === sequence[index]) {
      index += 1
      if (index === sequence.length) {
        index = 0
        onMatch()
        return true
      }
      return false
    }
    index = normalized === sequence[0] ? 1 : 0
    return false
  }
}

export type SearchEasterEgg = 'dance' | 'afk' | 'mrgl' | 'leeroy' | null

export function detectSearchEasterEgg(query: string): SearchEasterEgg {
  const q = query.trim().toLowerCase()
  if (q === '/dance') return 'dance'
  if (q === '/afk') return 'afk'
  if (q === 'mrglglgl') return 'mrgl'
  if (q === 'leeroy') return 'leeroy'
  return null
}

export function seasonalAccessory(now = new Date()): 'anniversary' | 'halloween' | null {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const month = parts.find((p) => p.type === 'month')?.value
  const day = parts.find((p) => p.type === 'day')?.value
  if (month === '11' && day === '23') return 'anniversary'
  if (month === '10' && day === '31') return 'halloween'
  return null
}
