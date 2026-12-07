import { createHmac, timingSafeEqual } from 'node:crypto'
import type { NotificationType } from './notifications'

/** Signs a stateless one-click unsubscribe token for `userId` (US-36.1). */
export function signDigestUnsubscribe(userId: string, secret: string): string {
  const sig = createHmac('sha256', secret).update(`digest-unsub:${userId}`).digest('base64url')
  return `${userId}.${sig}`
}

/** Verifies a stateless one-click unsubscribe token, returning `userId` or null. */
export function verifyDigestUnsubscribe(token: string, secret: string): string | null {
  const dot = token.indexOf('.')
  if (dot <= 0) return null
  const userId = token.slice(0, dot)
  const provided = token.slice(dot + 1)
  if (!userId || !provided) return null
  const expected = createHmac('sha256', secret).update(`digest-unsub:${userId}`).digest('base64url')
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  return userId
}

export function buildDigestEmail(input: {
  username: string
  locale: 'en' | 'fr'
  totalUnread: number
  byType: Partial<Record<NotificationType, number>>
  siteUrl: string
  unsubscribeUrl: string
}): { subject: string; text: string; html: string } {
  const fr = input.locale === 'fr'
  const subject = fr
    ? `Votre récapitulatif de la semaine (${input.totalUnread} non lues) — Legendary Shots`
    : `Your weekly summary (${input.totalUnread} unread) — Legendary Shots`
  const notifUrl = `${input.siteUrl.replace(/\/$/, '')}/${fr ? 'fr/' : ''}notifications`
  const lines = Object.entries(input.byType)
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([type, n]) => `- ${type}: ${n}`)

  const text = fr
    ? [
        `Bonjour ${input.username},`,
        '',
        `Vous avez ${input.totalUnread} notification(s) non lue(s) cette semaine sur Legendary Shots :`,
        ...lines,
        '',
        `Voir votre journal de quêtes : ${notifUrl}`,
        '',
        `Se désinscrire en un clic : ${input.unsubscribeUrl}`,
      ].join('\n')
    : [
        `Hello ${input.username},`,
        '',
        `You have ${input.totalUnread} unread notification(s) this week on Legendary Shots:`,
        ...lines,
        '',
        `Open your quest log: ${notifUrl}`,
        '',
        `One-click unsubscribe: ${input.unsubscribeUrl}`,
      ].join('\n')

  const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const html = `<!doctype html><html><body style="font-family:sans-serif;background:#101216;color:#f3efe6;padding:24px;">
<div style="max-width:560px;margin:0 auto;background:#191c22;padding:24px;border-radius:8px;">
<h1 style="margin:0 0 12px;font-size:20px;color:#ffd100;">Legendary Shots</h1>
<p>${escapeHtml(fr ? `Bonjour ${input.username},` : `Hello ${input.username},`)}</p>
<p>${escapeHtml(
    fr
      ? `Vous avez ${input.totalUnread} notification(s) non lue(s) cette semaine :`
      : `You have ${input.totalUnread} unread notification(s) this week:`,
  )}</p>
<ul>${lines.map((l) => `<li>${escapeHtml(l.slice(2))}</li>`).join('')}</ul>
<p><a href="${escapeHtml(notifUrl)}" style="display:inline-block;padding:10px 16px;background:#ffd100;color:#101216;text-decoration:none;border-radius:4px;font-weight:bold;">${escapeHtml(
    fr ? 'Voir le journal de quêtes' : 'Open quest log',
  )}</a></p>
<p style="font-size:12px;color:#9aa0a6;"><a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#9aa0a6;">${escapeHtml(
    fr ? 'Se désinscrire en un clic' : 'One-click unsubscribe',
  )}</a></p>
</div></body></html>`

  return { subject, text, html }
}
