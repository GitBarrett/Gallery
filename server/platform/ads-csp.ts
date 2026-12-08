const AD_ORIGINS = [
  'https://pagead2.googlesyndication.com',
  'https://googleads.g.doubleclick.net',
  'https://adservice.google.com',
]

/** Appends ad-network origins to an existing CSP header string only when `features.ads` is enabled (T-67). */
export function extendCspForAds(csp: string): string {
  const directives = new Set(['script-src', 'frame-src', 'connect-src', 'img-src'])
  return csp
    .split(';')
    .map((part) => {
      const trimmed = part.trim()
      if (!trimmed) return trimmed
      const [name] = trimmed.split(/\s+/, 1)
      if (!name || !directives.has(name)) return trimmed
      const missing = AD_ORIGINS.filter((origin) => !trimmed.includes(origin))
      return missing.length ? `${trimmed} ${missing.join(' ')}` : trimmed
    })
    .filter(Boolean)
    .join('; ')
}
