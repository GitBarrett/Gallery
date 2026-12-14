// Splits a quest intro on its [[quest words]] (US-81.8, T-74a). Plain text stays text: nothing is parsed as HTML.
export type QuestSegment = { text: string; quest: boolean }

export function splitQuestText(text: string): QuestSegment[] {
  return text
    .split(/\[\[([^[\]]+)\]\]/)
    .map((part, i) => ({ text: part, quest: i % 2 === 1 }))
    .filter((segment) => segment.text !== '')
}

// The caption of a capture with its quest word (US-81.9, T-74c): the first occurrence of the word, as text.
export function highlightWord(text: string, word: string | null): QuestSegment[] {
  const at = word ? text.indexOf(word) : -1
  if (!word || at < 0) return [{ text, quest: false }]
  return [
    { text: text.slice(0, at), quest: false },
    { text: word, quest: true },
    { text: text.slice(at + word.length), quest: false },
  ].filter((segment) => segment.text !== '')
}

// The loot named in the Konami window (US-80.1, T-74d): the active quest's object, else "Legendary Shot".
export function objectName(quest: { objectNameEn: string | null; objectNameFr: string | null } | null, locale: string) {
  return (locale === 'fr' ? quest?.objectNameFr : quest?.objectNameEn) || 'Legendary Shot'
}
