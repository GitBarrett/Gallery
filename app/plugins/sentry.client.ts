// Browser Sentry (T-03f), downloaded on the first error only (Q113 option 2, T-57i): a page without error loads none of
// it (about 70 KiB less JavaScript). Errors only, no personal data (no user, cookies, bodies or query); inactive
// without a DSN (local, tests). Errors raised before it loads are reported once it is there.
type Sentry = Pick<typeof import('@sentry/nuxt'), 'captureException' | 'captureMessage'>

/** 3xx and 4xx Nuxt errors (not found, redirects) are expected: never reported. */
const expected = (error: unknown) => {
  const status = (error as { statusCode?: unknown } | null)?.statusCode
  return typeof status === 'number' && status >= 300 && status < 500
}

/** Reports through Sentry, loaded once by `load` at the first report. */
export function lazyReporter(load: () => Promise<Sentry>) {
  let sentry: Promise<Sentry> | undefined
  const ready = () => (sentry ??= load())
  return {
    error(error: unknown) {
      if (!expected(error)) void ready().then((s) => s.captureException(error))
    },
    warning(message: string) {
      void ready().then((s) => s.captureMessage(message, 'warning'))
    },
  }
}

export default defineNuxtPlugin((nuxtApp) => {
  const { sentryDsn } = useRuntimeConfig().public
  if (!sentryDsn) return
  const report = lazyReporter(async () => {
    const Sentry = await import('@sentry/nuxt')
    Sentry.init({
      dsn: sentryDsn,
      dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false, httpHeaders: false },
      // The listeners below catch the global errors from the start: Sentry's own would report them twice
      integrations: (defaults) => defaults.filter((i) => i.name !== 'GlobalHandlers'),
    })
    return Sentry
  })
  nuxtApp.hook('vue:error', (error) => report.error(error))
  nuxtApp.hook('app:error', (error) => report.error(error))
  window.addEventListener('error', (e) => report.error(e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => report.error(e.reason))
  // CSP violation reports (08-securite.md § 5), without the query of the blocked URL
  document.addEventListener('securitypolicyviolation', (e) =>
    report.warning(`CSP: ${e.effectiveDirective} blocked ${e.blockedURI.split('?')[0]}`),
  )
})
