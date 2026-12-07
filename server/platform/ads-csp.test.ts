import { describe, expect, it } from 'vitest'
import { extendCspForAds } from './ads-csp'

describe('conditional ads CSP (T-67)', () => {
  it('appends ad origins only to script-src, frame-src, connect-src, img-src', () => {
    const base = "default-src 'self'; script-src 'self'; frame-src https://challenges.cloudflare.com; object-src 'none'"
    const extended = extendCspForAds(base)
    expect(extended).toContain("script-src 'self' https://pagead2.googlesyndication.com")
    expect(extended).toContain('frame-src https://challenges.cloudflare.com https://pagead2.googlesyndication.com')
    expect(extended).toContain("object-src 'none'")
    expect(extended).not.toContain("object-src 'none' https://pagead2")
  })
})
