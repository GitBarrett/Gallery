import { describe, expect, it, vi } from 'vitest'
import { greet } from './console-greeting'

describe('console greeting', () => {
  it('US-79.2 prints the ASCII logo and the bug report line on every page load', () => {
    const log = vi.fn()
    const line = 'Looking for guild? Report bugs: https://legendary.test/feedback'
    greet({ log, line })
    greet({ log, line })
    expect(log).toHaveBeenCalledTimes(2)
    const [message] = log.mock.calls[0]!
    expect(message).toContain(line)
    expect(message.split('\n').length).toBeGreaterThan(3) // the ASCII logo comes first
  })
})
