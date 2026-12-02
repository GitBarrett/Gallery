// Queue alerts (03-architecture.md § Observabilité, T-56, docs/runbooks/alerts.md): production `photo-process` above
// 500 waiting messages, or any production dead-letter queue not empty, on average over the last 15 minutes (the
// analytics only give averages; a dead-letter queue is never consumed, so it alerts every hour until emptied). Run hourly by the
// `alerts` workflow: a failure exits 1, and GitHub emails the failed run. Previews (`-pr-{n}`) are ignored.
// Variables: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID.
import { pathToFileURL } from 'node:url'
import { cf, env } from './cloud.mjs'

export const PHOTO_BACKLOG_MAX = 500

/** Problems from the queue names and their largest backlog: `[{ name, messages }]`. */
export function queueProblems(backlogs) {
  return backlogs
    .filter(({ name }) => !/-pr-\d+$/.test(name))
    .flatMap(({ name, messages }) => {
      if (name.endsWith('-dlq') && messages > 0) return [`${name}: ${messages} message(s) in the dead-letter queue`]
      if (name === 'photo-process' && messages > PHOTO_BACKLOG_MAX)
        return [`${name}: ${messages} messages waiting (more than ${PHOTO_BACKLOG_MAX})`]
      return []
    })
}

async function backlogs() {
  const names = new Map()
  for (let page = 1; ; page++) {
    const { result } = await cf('GET', `queues?per_page=100&page=${page}`)
    for (const q of result) names.set(q.queue_id, q.queue_name)
    if (result.length < 100) break
  }
  const since = new Date(Date.now() - 15 * 60_000).toISOString()
  const query = `{ viewer { accounts(filter: { accountTag: "${env('CLOUDFLARE_ACCOUNT_ID')}" }) {
    queueBacklogAdaptiveGroups(limit: 1000, filter: { datetime_geq: "${since}" }) {
      avg { messages } dimensions { queueId } } } } }`
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${env('CLOUDFLARE_API_TOKEN')}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const json = await res.json()
  if (!res.ok || json.errors?.length) throw new Error(`GraphQL: ${res.status} ${JSON.stringify(json.errors)}`)
  const rows = json.data.viewer.accounts[0]?.queueBacklogAdaptiveGroups ?? []
  return rows.map((r) => ({ name: names.get(r.dimensions.queueId) ?? r.dimensions.queueId, messages: r.avg.messages }))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = queueProblems(await backlogs())
  for (const problem of problems) console.log(`::error::${problem}`)
  if (problems.length) process.exit(1)
  console.log('queues ok')
}
