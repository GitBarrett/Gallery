import { z } from 'zod'
import type { Mailer } from '../application/ports'
import type { Logger } from '../../../platform/logger'
import { emailHtml } from './email-html'

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

const sent = z.object({ id: z.string() })

/**
 * Resend REST API, with the HTML version in the colours of the site (T-57s) next to the text. Errors carry the status
 * only: the provider's message may quote the recipient.
 */
export const resendMailer = ({
  apiKey,
  from,
  siteUrl,
  fetch,
}: {
  apiKey: string
  from: string
  siteUrl: string
  fetch: Fetch
}): Mailer => ({
  async send(message) {
    const { to, subject, text } = message
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, text, html: emailHtml(message, siteUrl) }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Resend refused the email (status ${response.status})`)
    sent.parse(await response.json())
  },
})

/** Fake provider (local, previews): nothing is sent, only the subject is logged (no address, no link). */
export const fakeMailer = (logger: Logger): Mailer => ({
  async send({ subject }) {
    logger.info('email not sent: fake provider', { subject })
  },
})
