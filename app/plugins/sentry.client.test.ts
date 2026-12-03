import { describe, expect, it, vi } from 'vitest'
import { lazyReporter } from './sentry.client'

function setup() {
  const sentry = { captureException: vi.fn(), captureMessage: vi.fn() }
  const load = vi.fn(async () => sentry as never)
  return { sentry, load, report: lazyReporter(load) }
}

describe('lazyReporter', () => {
  it('US-68.1 downloads Sentry on the first report only, once', async () => {
    const { sentry, load, report } = setup()
    expect(load).not.toHaveBeenCalled()
    const boom = new Error('boom')
    report.error(boom)
    report.warning('CSP: script-src blocked https://evil.example')
    await vi.waitFor(() => expect(sentry.captureMessage).toHaveBeenCalled())
    expect(load).toHaveBeenCalledTimes(1)
    expect(sentry.captureException).toHaveBeenCalledWith(boom)
    expect(sentry.captureMessage).toHaveBeenCalledWith('CSP: script-src blocked https://evil.example', 'warning')
  })

  it('never reports an expected 3xx or 4xx Nuxt error, nor loads Sentry for it', async () => {
    const { load, report } = setup()
    report.error({ statusCode: 404 })
    report.error({ statusCode: 302 })
    expect(load).not.toHaveBeenCalled()
  })
})
