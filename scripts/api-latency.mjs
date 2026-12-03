// node scripts/api-latency.mjs <base URL> — p95 of the public read APIs under 300 ms (US-68.4, T-57c), measured on the
// preview by the CI. Sequential calls after a warm-up (the first ones open the isolate and the database connection).
// Variables: CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET (absent: no header, e.g. public site).
import { p95 } from './lighthouse-thresholds.mjs'

const base = process.argv[2]?.replace(/\/$/, '')
if (!base) throw new Error('usage : node scripts/api-latency.mjs <base URL>')
const P95_MAX_MS = 300
const WARM_UP = 3
const SAMPLES = 20
const { CF_ACCESS_CLIENT_ID: id, CF_ACCESS_CLIENT_SECRET: secret } = process.env
const headers = id && secret ? { 'cf-access-client-id': id, 'cf-access-client-secret': secret } : {}

async function timed(path) {
  const start = performance.now()
  const res = await fetch(`${base}${path}`, { headers })
  await res.arrayBuffer()
  if (!res.ok) throw new Error(`${path} : HTTP ${res.status}`)
  return performance.now() - start
}

const { items } = await (await fetch(`${base}/api/photos`, { headers })).json()
const photo = items?.[0]
const paths = [
  '/api/home',
  '/api/photos',
  '/api/photos?version=wow-forever',
  '/api/game-versions',
  '/api/search?q=elwynn',
  ...(photo ? [`/api/photos/${photo.id}`, `/api/photos/${photo.id}/comments`, `/api/photos/${photo.id}/related`] : []),
]

let failed = false
for (const path of paths) {
  for (let i = 0; i < WARM_UP; i++) await timed(path)
  const durations = []
  for (let i = 0; i < SAMPLES; i++) durations.push(await timed(path))
  const value = Math.round(p95(durations))
  console.log(`${path} → p95 ${value} ms${value < P95_MAX_MS ? ' ✓' : ` ✗ ≥ ${P95_MAX_MS}`}`)
  failed ||= value >= P95_MAX_MS
}
if (failed) process.exit(1)
