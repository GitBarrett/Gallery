import { describe, expect, it } from 'vitest'
import { highlightWord, splitQuestText } from './questText'

describe('quest text (US-81.8)', () => {
  it('US-81.8 marks the [[words]] of an intro and keeps the rest as plain text', () => {
    expect(splitQuestText('Begin with [[alpha]], then go.')).toEqual([
      { text: 'Begin with ', quest: false },
      { text: 'alpha', quest: true },
      { text: ', then go.', quest: false },
    ])
  })

  it('US-81.8 never reads markup: an HTML tag stays text', () => {
    expect(splitQuestText('<b>[[x]]</b>')).toEqual([
      { text: '<b>', quest: false },
      { text: 'x', quest: true },
      { text: '</b>', quest: false },
    ])
  })

  it('US-81.8 leaves an empty or unclosed mark as text', () => {
    expect(splitQuestText('[[]] and [[open')).toEqual([{ text: '[[]] and [[open', quest: false }])
  })
})

describe('caption highlight (US-81.9)', () => {
  it('US-81.9 marks the first occurrence of the highlight word in the caption, as text', () => {
    expect(highlightWord('Sample caption with a word.', 'word')).toEqual([
      { text: 'Sample caption with a ', quest: false },
      { text: 'word', quest: true },
      { text: '.', quest: false },
    ])
  })

  it('US-81.9 leaves the caption as it is without a highlight, or when the word is not in it', () => {
    expect(highlightWord('A caption', null)).toEqual([{ text: 'A caption', quest: false }])
    expect(highlightWord('A caption', 'other')).toEqual([{ text: 'A caption', quest: false }])
  })
})
