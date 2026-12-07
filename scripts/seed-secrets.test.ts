import { describe, expect, it } from 'vitest'
import { hashSecretAnswer as serverHash } from '../server/modules/secrets/domain/secrets'
import { hashSecretAnswer as cliHash, parseQuestsInput } from './seed-secrets.mjs'

describe('scripts/seed-secrets (T-74)', () => {
  it('computes the exact same HMAC-SHA256 as the server secrets domain', () => {
    const questId = '0193a000-0000-7000-8000-0000000000q1'
    const secretKey = 'test-ip-hash-key-at-least-32-chars'
    expect(cliHash('  Zephras   Isle ', questId, secretKey)).toBe(serverHash('zephras isle', questId, secretKey))
  })

  it('parses a quests JSON array with defaults', () => {
    const quests = parseQuestsInput(
      JSON.stringify([
        {
          slug: 'the-lost-shot',
          titleEn: 'The Lost Shot',
          titleFr: 'La Capture Perdue',
          steps: [{ stepOrder: 1, answer: 'mrglglgl', clueEn: 'En', clueFr: 'Fr' }],
        },
      ]),
    )
    expect(quests[0]).toMatchObject({
      slug: 'the-lost-shot',
      badgeKey: 'secret_keeper',
      steps: [{ stepOrder: 1, triggerType: 'text', requiredContext: null, answer: 'mrglglgl' }],
    })
  })
})
