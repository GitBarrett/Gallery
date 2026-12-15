import { describe, expect, it } from 'vitest'
import { splitQuestText } from './questText'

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
