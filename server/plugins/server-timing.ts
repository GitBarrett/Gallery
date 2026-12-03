import { loadConfig } from '../platform/config'

// Previews only (US-68.4, T-57j): `Server-Timing: app;dur=<ms>` on the /api answers, the time spent in the Worker,
// read by scripts/api-latency.mjs (from a US runner, the trip to Frankfurt alone takes about 250 ms). Never in
// production: no processing time handed to visitors.
export default defineNitroPlugin((nitroApp) => {
  if (loadConfig(process.env).deployEnv !== 'preview') return
  const started = new WeakMap<object, number>()
  nitroApp.hooks.hook('request', (event) => {
    if (event.path.startsWith('/api/')) started.set(event, performance.now())
  })
  nitroApp.hooks.hook('beforeResponse', (event) => {
    const start = started.get(event)
    if (start !== undefined)
      setResponseHeader(event, 'server-timing', `app;dur=${Math.round(performance.now() - start)}`)
  })
})
