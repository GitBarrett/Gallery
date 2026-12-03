// node scripts/lighthouse.mjs <base URL> — mobile Lighthouse on the home, category and photo pages (US-68.1, US-68.2,
// T-04b, T-57c). Chromium is driven by Playwright: the Access service token is only added to requests for the
// preview, never to third parties (Web Analytics, Sentry); Lighthouse attaches through the debugging port.
// Variables: CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET (absent: no header, e.g. public site).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import lighthouse from 'lighthouse'
import { failedBudgets, failedThresholds, median } from './lighthouse-thresholds.mjs'

const base = process.argv[2]?.replace(/\/$/, '')
if (!base) throw new Error('usage : node scripts/lighthouse.mjs <base URL>')
const RUNS = 3 // median of 3 runs: the performance score varies from one run to the next
const PORT = 9333
const { CF_ACCESS_CLIENT_ID: id, CF_ACCESS_CLIENT_SECRET: secret } = process.env
const access = id && secret ? { 'cf-access-client-id': id, 'cf-access-client-secret': secret } : {}

// The photo page of the latest published capture, when the site holds one (previews: after the upload E2E specs)
const { items } = await (await fetch(`${base}/api/photos`, { headers: access })).json()
const urls = [`${base}/`, `${base}/v/wow-forever`, ...(items?.length ? [`${base}/p/${items[0].id}`] : [])]
if (urls.length < 3) console.log('No published capture: photo page not measured')

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'lh-')), {
  args: [`--remote-debugging-port=${PORT}`],
})
await context.route(`${new URL(base).origin}/**`, (route) =>
  route.continue({ headers: { ...route.request().headers(), ...access } }),
)

const bytes = (lhr, type) =>
  lhr.audits['resource-summary'].details?.items.find((i) => i.resourceType === type)?.transferSize
let failed = false
for (const url of urls) {
  const runs = []
  for (let i = 0; i < RUNS; i++) {
    const { lhr } = await lighthouse(url, { port: PORT, output: 'json', logLevel: 'error' })
    if (lhr.runtimeError) throw new Error(`${url} : ${lhr.runtimeError.message}`)
    runs.push({
      ...Object.fromEntries(Object.entries(lhr.categories).map(([key, c]) => [key, c.score])),
      script: bytes(lhr, 'script'),
      total: bytes(lhr, 'total'),
      lcp: lhr.audits['largest-contentful-paint'].numericValue,
      cls: lhr.audits['cumulative-layout-shift'].numericValue,
    })
  }
  const result = median(runs)
  const all = [...failedThresholds(result), ...failedBudgets(result, url === `${base}/`)]
  // shortcut: photo page LCP reported, not blocking (Q115): from the US runners its document crosses the Atlantic
  // and Access (2.7 s, against 2.0 s from France); blocking once measured from Europe
  const warnings = url.includes('/p/') ? all.filter((f) => f.startsWith('LCP')) : []
  const failures = all.filter((f) => !warnings.includes(f))
  const verdict = failures.length ? ` ✗ ${failures.join(', ')}` : ' ✓'
  console.log(
    `${url} → ${JSON.stringify(result)}${verdict}${warnings.length ? ` (warning: ${warnings.join(', ')})` : ''}`,
  )
  failed ||= failures.length > 0
}
await context.close()
if (failed) process.exit(1)
