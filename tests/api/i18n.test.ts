import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { describe, expect, it } from 'vitest'

process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
await startTestServer()

const page = (path: string, language: string) =>
  fetch(path, { headers: { accept: 'text/html', 'accept-language': language }, redirect: 'manual' })

describe('language (US-62, T-57t)', () => {
  it('US-62.1 a French browser gets the site in English on /, without a language cookie', async () => {
    const home = await page('/', 'fr-FR,fr;q=0.9')
    expect(home.status).toBe(200)
    expect(await home.text()).toContain('<html lang="en"')
    expect(home.headers.getSetCookie().some((cookie) => cookie.startsWith('i18n_redirected='))).toBe(false)
  })

  it('US-62.2 the language is the one of the address', async () => {
    const french = await page('/fr/terms', 'en-US')
    expect(french.status).toBe(200)
    expect(await french.text()).toContain('<html lang="fr"')
  })
})
