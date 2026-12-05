import { expect, it } from 'vitest'
import { mailerContract } from '../../../../tests/contracts/mailer.contract'
import { recordingMailer } from '../../../../tests/fakes/recording-mailer'
import type { EmailMessage } from '../application/ports'
import { resendMailer } from './resend-mailer'

const FROM = 'Legendary Shots <noreply@legendaryshots.cc>'
const SITE = 'https://legendaryshots.cc'

// Resend API replaced by a fetch that checks the request like the provider would
function resendApi({ refusing }: { refusing: boolean }) {
  const delivered: EmailMessage[] = []
  const requests: { url: string; init: RequestInit }[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    requests.push({ url, init })
    if (refusing) return Response.json({ name: 'validation_error', message: 'Invalid `to` field' }, { status: 422 })
    const body = JSON.parse(String(init.body))
    delivered.push({ to: body.to, subject: body.subject, text: body.text })
    return Response.json({ id: crypto.randomUUID() })
  }
  return { fetch, delivered, requests }
}

mailerContract('recording fake', ({ refusing }) => {
  const { mailer, sent } = recordingMailer({ refusing })
  return { mailer, delivered: () => sent }
})

mailerContract('Resend', ({ refusing }) => {
  const api = resendApi({ refusing })
  return {
    mailer: resendMailer({ apiKey: 're_test', from: FROM, siteUrl: SITE, fetch: api.fetch }),
    delivered: () => api.delivered,
  }
})

it('Resend: authenticates with the key and sends from the configured sender', async () => {
  const api = resendApi({ refusing: false })
  await resendMailer({ apiKey: 're_test', from: FROM, siteUrl: SITE, fetch: api.fetch }).send({
    to: 'a@example.com',
    subject: 's',
    text: 't',
  })
  const [{ url, init }] = api.requests as [{ url: string; init: RequestInit }]
  expect(url).toBe('https://api.resend.com/emails')
  expect(init.headers).toMatchObject({ Authorization: 'Bearer re_test' })
  expect(JSON.parse(String(init.body))).toMatchObject({ from: FROM })
})

it('Resend: rejects an answer without message id', async () => {
  const fetch = async () => Response.json({ unexpected: true })
  await expect(
    resendMailer({ apiKey: 're_test', from: FROM, siteUrl: SITE, fetch }).send({
      to: 'a@example.com',
      subject: 's',
      text: 't',
    }),
  ).rejects.toThrow()
})

it('T-57s sends an HTML version in the colours of the site: the link as a button, every text escaped', async () => {
  const api = resendApi({ refusing: false })
  const link = 'https://legendaryshots.cc/fr/reset#token'
  await resendMailer({ apiKey: 're_test', from: FROM, siteUrl: SITE, fetch: api.fetch }).send({
    to: 'a@example.com',
    subject: 'Réinitialisez votre mot de passe',
    text: `Bonjour <b>Ash</b>,\n\nChoisissez un nouveau mot de passe :\n${link}\n\nCe lien est valable 1 heure.`,
    button: 'Choisir un nouveau mot de passe',
    locale: 'fr',
  })
  const { html, text } = JSON.parse(String(api.requests[0]!.init.body))
  expect(text).toContain(link) // the text version is still sent
  expect(html).toContain('<html lang="fr">')
  expect(html).toContain(`<a href="${link}"`)
  expect(html).toContain('Choisir un nouveau mot de passe</a>')
  expect(html).toContain('Bonjour &lt;b&gt;Ash&lt;/b&gt;,')
  expect(html).not.toContain('<b>Ash</b>')
  expect(html).toContain(`${SITE}/icons/icon-192.png`)
  expect(html).toContain('#e8b54a') // the gold of the site
})
