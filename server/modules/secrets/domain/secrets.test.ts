import { describe, expect, it } from 'vitest'
import { hashSecretAnswer, normalizeSecretAnswer, verifySecretAnswer } from './secrets'

describe('secrets domain (US-81.2)', () => {
  it('normalizes NFKC, case, and whitespace before HMAC comparison', () => {
    expect(normalizeSecretAnswer('  Ｔｈｅ   Lost   Shot  ')).toBe('the lost shot')
    const expected = hashSecretAnswer('The Lost Shot', 'q-1', 'secret')
    expect(verifySecretAnswer('  ｔｈｅ   lost  shot ', expected, 'q-1', 'secret')).toBe(true)
    expect(verifySecretAnswer('wrong answer', expected, 'q-1', 'secret')).toBe(false)
    expect(verifySecretAnswer('The Lost Shot', expected, 'q-2', 'secret')).toBe(false)
  })
})
