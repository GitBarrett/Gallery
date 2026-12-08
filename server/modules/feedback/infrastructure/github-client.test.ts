import { describe, expect, it } from 'vitest'
import { fakeGitHubClient, githubAppClient } from './github-client'

// A real RSA key pair, so the App JWT can be verified with the public key (US-60.1)
async function keyPair() {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  let binary = ''
  for (const b of der) binary += String.fromCharCode(b)
  const body = btoa(binary)
    .match(/.{1,64}/g)!
    .join('\n')
  const pem = `-----BEGIN PRIVATE KEY-----\n${body}\n-----END PRIVATE KEY-----`
  return { publicKey: pair.publicKey, pem }
}

type Call = { url: string; init: RequestInit }

function fakeFetch(responses: Record<string, Response | (() => Response)>) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init })
    const key = Object.keys(responses).find((k) => url.includes(k))
    if (!key) throw new Error(`unexpected ${url}`)
    const entry = responses[key]!
    return typeof entry === 'function' ? entry() : entry.clone()
  }
  return { calls, fetch }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('GitHub App client (US-60.1, US-60.5)', () => {
  it('US-60.1 signs an app JWT with the private key, then opens an issue with the installation token', async () => {
    const { publicKey, pem } = await keyPair()
    const { calls, fetch } = fakeFetch({
      access_tokens: json({ token: 'ghs_installation' }, 201),
      '/repos/acme/feedback/issues': json({ number: 42 }, 201),
    })
    const client = githubAppClient({
      appId: '123',
      installationId: '456',
      privateKey: pem,
      repo: 'acme/feedback',
      fetch,
    })

    const res = await client.createIssue({ title: 'Upload fails', body: 'Details', labels: ['bug'] })
    expect(res).toEqual({ issueNumber: 42 })

    // The token request carries a JWT that verifies with the public key and names the app
    const tokenCall = calls[0]!
    expect(tokenCall.url).toBe('https://api.github.com/app/installations/456/access_tokens')
    const jwt = (tokenCall.init.headers as Record<string, string>).authorization!.replace('Bearer ', '')
    const [header, payload, signature] = jwt.split('.')
    const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      b64(signature!),
      new TextEncoder().encode(`${header}.${payload}`),
    )
    expect(valid).toBe(true)
    const claims = JSON.parse(new TextDecoder().decode(b64(payload!)))
    expect(claims.iss).toBe('123')
    expect(claims.exp - claims.iat).toBeGreaterThan(0)

    // The issue is opened with the installation token, and the body is the input as JSON
    const issueCall = calls[1]!
    expect((issueCall.init.headers as Record<string, string>).authorization).toBe('Bearer ghs_installation')
    expect(JSON.parse(issueCall.init.body as string)).toEqual({
      title: 'Upload fails',
      body: 'Details',
      labels: ['bug'],
    })
  })

  it('US-60.5 comments on an issue with the installation token', async () => {
    const { pem } = await keyPair()
    const { calls, fetch } = fakeFetch({
      access_tokens: json({ token: 'ghs_t' }, 201),
      '/issues/42/comments': new Response(null, { status: 201 }),
    })
    const client = githubAppClient({ appId: '1', installationId: '2', privateKey: pem, repo: 'acme/feedback', fetch })
    await expect(client.commentIssue(42, 'Fixed in the next release.')).resolves.toBeUndefined()
    expect(calls[1]!.url).toBe('https://api.github.com/repos/acme/feedback/issues/42/comments')
    expect(JSON.parse(calls[1]!.init.body as string)).toEqual({ body: 'Fixed in the next release.' })
  })

  it('US-60.1 fails loudly when GitHub refuses the token, the issue or the comment', async () => {
    const { pem } = await keyPair()
    const refusedToken = githubAppClient({
      appId: '1',
      installationId: '2',
      privateKey: pem,
      repo: 'acme/feedback',
      fetch: fakeFetch({ access_tokens: json({ message: 'no' }, 401) }).fetch,
    })
    await expect(refusedToken.createIssue({ title: 't', body: 'b', labels: [] })).rejects.toThrow(
      'GitHub App token failed: 401',
    )

    const refusedIssue = githubAppClient({
      appId: '1',
      installationId: '2',
      privateKey: pem,
      repo: 'acme/feedback',
      fetch: fakeFetch({ access_tokens: json({ token: 't' }, 201), '/issues': json({}, 422) }).fetch,
    })
    await expect(refusedIssue.createIssue({ title: 't', body: 'b', labels: [] })).rejects.toThrow(
      'GitHub createIssue failed: 422',
    )

    const refusedComment = githubAppClient({
      appId: '1',
      installationId: '2',
      privateKey: pem,
      repo: 'acme/feedback',
      fetch: fakeFetch({ access_tokens: json({ token: 't' }, 201), '/comments': new Response(null, { status: 403 }) })
        .fetch,
    })
    await expect(refusedComment.commentIssue(7, 'hi')).rejects.toThrow('GitHub commentIssue failed: 403')
  })

  it('US-60.1 numbers the fake issues in order, for local runs and previews', async () => {
    const logged: unknown[] = []
    const logger = { info: (...args: unknown[]) => logged.push(args) } as never
    const client = fakeGitHubClient(logger)
    expect(await client.createIssue({ title: 'a', body: 'b', labels: [] })).toEqual({ issueNumber: 1 })
    expect(await client.createIssue({ title: 'c', body: 'd', labels: [] })).toEqual({ issueNumber: 2 })
    await client.commentIssue(2, 'thanks')
    expect(logged).toHaveLength(3)
    // Works without a logger too
    await expect(fakeGitHubClient().commentIssue(1, 'x')).resolves.toBeUndefined()
  })
})
