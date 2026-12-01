import { describe, expect, it } from 'vitest'
import {
  canSubmitCategory,
  feedbackIncomingKey,
  isBotSubmission,
  MEMBER_DAILY_RULE,
  MEMBER_HOURLY_RULE,
  rateLimitPlanFor,
  sanitizePageUrl,
  sanitizeUserAgent,
  VISITOR_DAILY_RULE,
  VISITOR_HOURLY_RULE,
  YOUNG_DAILY_RULE,
} from './rules'

const now = new Date('2026-11-28T12:00:00Z')

describe('feedback domain rules', () => {
  it('US-60.4 flags non-empty honeypot or < 3000 ms elapsed time as bot submission', () => {
    expect(isBotSubmission('http://spam.example', 5000)).toBe(true)
    expect(isBotSubmission('  bot  ', 5000)).toBe(true)
    expect(isBotSubmission('', 2999)).toBe(true)
    expect(isBotSubmission(undefined, 0)).toBe(true)
    expect(isBotSubmission('', 3000)).toBe(false)
    expect(isBotSubmission('   ', 4000)).toBe(false)
  })

  it('US-60.2 allows only cant_sign_in for visitors and unverified users, and all categories for verified', () => {
    expect(canSubmitCategory(null, 'cant_sign_in').ok).toBe(true)
    expect(canSubmitCategory(null, 'upload_failed')).toEqual({ ok: false, error: 'category_forbidden' })
    expect(canSubmitCategory({ emailVerified: false }, 'display')).toEqual({
      ok: false,
      error: 'category_forbidden',
    })
    expect(canSubmitCategory({ emailVerified: false }, 'cant_sign_in').ok).toBe(true)
    expect(canSubmitCategory({ emailVerified: true }, 'upload_failed').ok).toBe(true)
  })

  it('sanitizes pageUrl and userAgent safely', () => {
    expect(sanitizePageUrl(undefined)).toBeNull()
    expect(sanitizePageUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizePageUrl('not a url')).toBeNull()
    expect(sanitizePageUrl('https://user:pass@legendaryshots.gg/explore?q=1#frag')).toBe(
      'https://legendaryshots.gg/explore?q=1',
    )
    expect(sanitizePageUrl('/upload#step1')).toBe('/upload')
    expect(sanitizeUserAgent(undefined)).toBeNull()
    expect(sanitizeUserAgent('   ')).toBeNull()
    expect(sanitizeUserAgent('x'.repeat(600))?.length).toBe(500)
    expect(feedbackIncomingKey('abc')).toBe('feedback/incoming/abc')
  })

  it('US-60.3 chooses tiered rate limit rules for visitor, young (<24h), and established accounts', () => {
    expect(rateLimitPlanFor(null, null, 'iphash', now)).toEqual({
      subject: 'ip:iphash',
      hourly: VISITOR_HOURLY_RULE,
      daily: VISITOR_DAILY_RULE,
      rules: [VISITOR_HOURLY_RULE, VISITOR_DAILY_RULE],
    })
    expect(rateLimitPlanFor({ id: 'u1', emailVerified: false }, new Date('2026-01-01'), 'iphash', now).subject).toBe(
      'ip:iphash',
    )
    expect(
      rateLimitPlanFor({ id: 'u1', emailVerified: true }, new Date('2026-11-28T00:00:00Z'), 'iphash', now),
    ).toEqual({
      subject: 'user:u1',
      hourly: YOUNG_DAILY_RULE,
      daily: null,
      rules: [YOUNG_DAILY_RULE],
    })
    expect(
      rateLimitPlanFor({ id: 'u1', emailVerified: true }, new Date('2026-11-26T00:00:00Z'), 'iphash', now),
    ).toEqual({
      subject: 'user:u1',
      hourly: MEMBER_HOURLY_RULE,
      daily: MEMBER_DAILY_RULE,
      rules: [MEMBER_HOURLY_RULE, MEMBER_DAILY_RULE],
    })
  })
})
