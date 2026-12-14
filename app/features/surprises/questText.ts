// Splits a quest intro on its [[quest words]] (US-81.8, T-74a). Plain text stays text: nothing is parsed as HTML.
export type QuestSegment = { text: string; quest: boolean }

export function splitQuestText(text: string): QuestSegment[] {
  return text
    .split(/\[\[([^[\]]+)\]\]/)
    .map((part, i) => ({ text: part, quest: i % 2 === 1 }))
    .filter((segment) => segment.text !== '')
}
