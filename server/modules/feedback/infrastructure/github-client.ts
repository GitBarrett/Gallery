import type { Logger } from '../../../platform/logger'
import type { FeedbackGitHubClient } from '../application/ports'

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function pemToPkcs8(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '')
  const raw = atob(clean)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out.buffer
}

async function signAppJwt(appId: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const enc = new TextEncoder()
  const header = base64Url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })))
  const payload = base64Url(enc.encode(JSON.stringify({ iss: appId, iat: now - 60, exp: now + 540 })))
  const signingInput = `${header}.${payload}`
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(signingInput)))
  return `${signingInput}.${base64Url(sig)}`
}

/** GitHub App client for creating and commenting on feedback issues (US-60.1, US-60.5). */
export function githubAppClient(deps: {
  appId: string
  installationId: string
  privateKey: string
  repo: string
  fetch: Fetcher
}): FeedbackGitHubClient {
  const apiBase = 'https://api.github.com'

  async function installationToken(): Promise<string> {
    const jwt = await signAppJwt(deps.appId, deps.privateKey)
    const res = await deps.fetch(`${apiBase}/app/installations/${deps.installationId}/access_tokens`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${jwt}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'LegendaryShots-Feedback/1.0',
      },
    })
    if (!res.ok) throw new Error(`GitHub App token failed: ${res.status}`)
    const data = (await res.json()) as { token: string }
    return data.token
  }

  return {
    async createIssue(input) {
      const token = await installationToken()
      const res = await deps.fetch(`${apiBase}/repos/${deps.repo}/issues`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/vnd.github+json',
          'content-type': 'application/json',
          'user-agent': 'LegendaryShots-Feedback/1.0',
        },
        body: JSON.stringify(input),
      })
      if (!res.ok) throw new Error(`GitHub createIssue failed: ${res.status}`)
      const data = (await res.json()) as { number: number }
      return { issueNumber: data.number }
    },
    async commentIssue(issueNumber, body) {
      const token = await installationToken()
      const res = await deps.fetch(`${apiBase}/repos/${deps.repo}/issues/${issueNumber}/comments`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/vnd.github+json',
          'content-type': 'application/json',
          'user-agent': 'LegendaryShots-Feedback/1.0',
        },
        body: JSON.stringify({ body }),
      })
      if (!res.ok) throw new Error(`GitHub commentIssue failed: ${res.status}`)
    },
  }
}

/** Fake GitHub client for local runs, previews, and tests (NUXT_FAKE_PROVIDERS=true). */
export function fakeGitHubClient(logger?: Logger): FeedbackGitHubClient {
  let seq = 1
  return {
    async createIssue(input) {
      const issueNumber = seq++
      logger?.info('fake github issue created', { issueNumber, title: input.title, labels: input.labels })
      return { issueNumber }
    },
    async commentIssue(issueNumber, body) {
      logger?.info('fake github issue commented', { issueNumber, length: body.length })
    },
  }
}
