import { describe, expect, it } from 'vitest'
import { queueProblems } from './queue-alerts.mjs'

describe('queueProblems', () => {
  it('alerts on a production dead-letter queue not empty and on photo-process above 500', () => {
    expect(
      queueProblems([
        { name: 'emails-dlq', messages: 2 },
        { name: 'photo-process', messages: 501 },
        { name: 'emails', messages: 40 },
        { name: 'photo-process-dlq', messages: 0 },
      ]),
    ).toEqual([
      'emails-dlq: 2 message(s) in the dead-letter queue',
      'photo-process: 501 messages waiting (more than 500)',
    ])
  })

  it('ignores the previews and a normal backlog', () => {
    expect(
      queueProblems([
        { name: 'emails-dlq-pr-164', messages: 9 },
        { name: 'photo-process-pr-12', messages: 900 },
        { name: 'photo-process', messages: 500 },
      ]),
    ).toEqual([])
  })
})
