import { describe, expect, it } from 'vitest'
import {
  allowedCategoriesFor,
  BUG_REPORT_CATEGORIES,
  BUG_REPORT_MAX_CHARS,
  BUG_REPORT_MIN_CHARS,
  countLinks,
  formatBugReportReference,
  hasInsult,
  normalizeBugReportText,
  validateBugReportBody,
  VISITOR_BUG_CATEGORY,
} from './feedback'

describe('feedback domain rules', () => {
  it('US-60.1 accepts trimmed text between 20 and 5000 code points with up to 2 links', () => {
    const valid = '  The upload button froze on step 2 after selecting a PNG screenshot.  '
    expect(validateBugReportBody(valid)).toEqual({ ok: true, value: valid.trim() })
    expect(validateBugReportBody('a'.repeat(BUG_REPORT_MIN_CHARS)).ok).toBe(true)
    expect(validateBugReportBody('a'.repeat(BUG_REPORT_MAX_CHARS)).ok).toBe(true)
    expect(validateBugReportBody('é'.repeat(BUG_REPORT_MIN_CHARS)).ok).toBe(true)
    expect(validateBugReportBody('Check https://a.test and www.b.test for details here').ok).toBe(true)
  })

  it('rejects too short, too long, >2 links, or insulting text', () => {
    expect(validateBugReportBody('too short')).toEqual({ ok: false, error: 'too_short' })
    expect(validateBugReportBody('a'.repeat(BUG_REPORT_MAX_CHARS + 1))).toEqual({ ok: false, error: 'too_long' })
    expect(validateBugReportBody('See https://a.test https://b.test https://c.test please')).toEqual({
      ok: false,
      error: 'too_many_links',
    })
    expect(validateBugReportBody('This broken site is pure bullshit on upload')).toEqual({
      ok: false,
      error: 'insult',
    })
    expect(countLinks('https://a.test and www.b.test')).toBe(2)
    expect(hasInsult('connard')).toBe(true)
  })

  it('US-60.5 normalizes NFKC, case and whitespace for duplicate fingerprinting', () => {
    expect(normalizeBugReportText('  Upload   FAILED\n\tＦｉｌｅ  ')).toBe('upload failed file')
  })

  it('formats deterministic BR-YYMM-XXXX reference', () => {
    expect(formatBugReportReference('0193a000-0000-7000-8000-00000000a1b2', new Date('2026-11-28T12:00:00Z'))).toBe(
      'BR-2611-A1B2',
    )
  })

  it('US-60.2 restricts visitors and unverified users to cant_sign_in', () => {
    expect(allowedCategoriesFor(null)).toEqual([VISITOR_BUG_CATEGORY])
    expect(allowedCategoriesFor({ emailVerified: false })).toEqual([VISITOR_BUG_CATEGORY])
    expect(allowedCategoriesFor({ emailVerified: true })).toEqual(BUG_REPORT_CATEGORIES)
  })
})
