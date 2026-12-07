import { createHmac, timingSafeEqual } from 'node:crypto'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { Actor, Mailer } from './ports'

export type DataExportError =
  | { kind: 'rate_limited'; retryAfterSeconds: number }
  | { kind: 'not_found' }
  | { kind: 'invalid'; field: string; reason: string }

export const EXPORT_COOLDOWN_DAYS = 7
const DAY_MS = 24 * 60 * 60_000

export interface DataExportBundle {
  exportedAt: string
  account: {
    id: string
    username: string
    email: string | null
    bio: string | null
    locale: string
    faction: string | null
    createdAt: string
  }
  captures: Array<{
    id: string
    title: string | null
    status: string
    width: number
    height: number
    publishedAt: string | null
  }>
  comments: Array<{ id: string; photoId: string; body: string; createdAt: string }>
  likes: Array<{ photoId: string; createdAt: string }>
}

export interface DataExportRepository {
  latestForUser(userId: string): Promise<{ id: string; requestedAt: Date; expiresAt: Date } | null>
  create(input: { userId: string; requestedAt: Date; completedAt: Date; expiresAt: Date }): Promise<{ id: string }>
  findById(id: string): Promise<{ id: string; userId: string; expiresAt: Date } | null>
  collectBundle(userId: string, now: Date): Promise<DataExportBundle | null>
}

export function signExportToken(exportId: string, userId: string, expMs: number, secret: string): string {
  const payload = `${exportId}.${userId}.${expMs}`
  const sig = createHmac('sha256', secret).update(`data-export:${payload}`).digest('base64url')
  return `${payload}.${sig}`
}

export function verifyExportToken(
  token: string,
  secret: string,
  now: Date,
): { exportId: string; userId: string } | null {
  const parts = token.split('.')
  if (parts.length !== 4) return null
  const [exportId, userId, expStr, provided] = parts
  const expMs = Number(expStr)
  if (!exportId || !userId || !Number.isFinite(expMs) || expMs <= now.getTime()) return null
  const expected = createHmac('sha256', secret)
    .update(`data-export:${exportId}.${userId}.${expStr}`)
    .digest('base64url')
  const a = Buffer.from(provided ?? '')
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  return { exportId, userId }
}

/** US-06.1 & US-06.2: 1 export per 7 days; emails a 7-day signed download link. */
export const requestDataExport =
  (deps: { repo: DataExportRepository; mailer: Mailer; clock: Clock; secret: string; siteUrl: string }) =>
  async (cmd: { actor: Actor }): Promise<Result<{ id: string; expiresAt: string }, DataExportError>> => {
    const now = deps.clock.now()
    const latest = await deps.repo.latestForUser(cmd.actor.id)
    if (latest) {
      const nextAllowedAt = latest.requestedAt.getTime() + EXPORT_COOLDOWN_DAYS * DAY_MS
      if (now.getTime() < nextAllowedAt) {
        return err({
          kind: 'rate_limited',
          retryAfterSeconds: Math.ceil((nextAllowedAt - now.getTime()) / 1000),
        })
      }
    }

    const bundle = await deps.repo.collectBundle(cmd.actor.id, now)
    if (!bundle) return err({ kind: 'not_found' })

    const expiresAt = new Date(now.getTime() + EXPORT_COOLDOWN_DAYS * DAY_MS)
    const created = await deps.repo.create({ userId: cmd.actor.id, requestedAt: now, completedAt: now, expiresAt })
    if (bundle.account.email) {
      const token = signExportToken(created.id, cmd.actor.id, expiresAt.getTime(), deps.secret)
      const url = `${deps.siteUrl.replace(/\/$/, '')}/api/me/export/download?token=${encodeURIComponent(token)}`
      const fr = bundle.account.locale === 'fr'
      await deps.mailer.send({
        to: bundle.account.email,
        subject: fr ? 'Votre export de données — Legendary Shots' : 'Your data export — Legendary Shots',
        text: fr
          ? `Votre export est prêt (valable 7 jours) : ${url}`
          : `Your data export is ready (valid for 7 days): ${url}`,
      })
    }
    return ok({ id: created.id, expiresAt: expiresAt.toISOString() })
  }

/** US-06.1: downloads the JSON + originals manifest using a valid 7-day signed token. */
export const downloadDataExport =
  (deps: { repo: DataExportRepository; clock: Clock; secret: string }) =>
  async (query: { token: string }): Promise<Result<DataExportBundle, DataExportError>> => {
    const now = deps.clock.now()
    const verified = verifyExportToken(query.token, deps.secret, now)
    if (!verified) return err({ kind: 'invalid', field: 'token', reason: 'invalid' })
    const row = await deps.repo.findById(verified.exportId)
    if (!row || row.userId !== verified.userId || row.expiresAt.getTime() <= now.getTime()) {
      return err({ kind: 'invalid', field: 'token', reason: 'invalid' })
    }
    const bundle = await deps.repo.collectBundle(verified.userId, now)
    if (!bundle) return err({ kind: 'not_found' })
    return ok(bundle)
  }
