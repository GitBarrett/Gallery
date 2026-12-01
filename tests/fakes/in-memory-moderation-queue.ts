import type { ReportTarget } from '../../shared/domain/reports'
import type { SocialPlatform } from '../../shared/domain/social-links'
import type { ModerationQueueRepository, QueueItem } from '../../server/modules/moderation'

type Target = { targetType: ReportTarget; targetId: string; authorId: string; status: string; photoId: string | null }

/** In-memory moderation queue: the targets, their open reports (`resolvedAt` null) and the audit rows. */
export function inMemoryModerationQueue() {
  const targets: Target[] = []
  const reports: { targetType: ReportTarget; targetId: string; resolvedAt: Date | null }[] = []
  const audit: Parameters<ModerationQueueRepository['writeAudit']>[0][] = []
  const sanctions: (Parameters<ModerationQueueRepository['recordSanction']>[0] & { liftedBy?: string })[] = []
  const suspended = new Map<string, Date>()
  const identities = new Map<string, { email: string | null; oauth: { provider: string; subject: string }[] }>()
  const bannedRows: Parameters<ModerationQueueRepository['recordBannedIdentity']>[0][] = []
  const links: { userId: string; platform: SocialPlatform; handle: string }[] = []
  const find = (type: ReportTarget, id: string) => targets.find((t) => t.targetType === type && t.targetId === id)

  const repo: ModerationQueueRepository = {
    async listQueue(limit) {
      const open = (t: Target) =>
        reports.some((r) => r.targetType === t.targetType && r.targetId === t.targetId && !r.resolvedAt)
      return targets
        .filter((t) => t.status === 'pending_review' || open(t))
        .slice(0, limit)
        .map((t): QueueItem => ({
          ...t,
          authorUsername: t.authorId,
          text: null,
          since: new Date(0),
          scores: null,
          reports: [],
          links: links
            .filter((l) => t.targetType === 'profile' && l.userId === t.targetId)
            .map(({ platform, handle }) => ({ platform, handle })),
        }))
    },
    async findCapture(photoId) {
      const t = find('photo', photoId)
      return t
        ? {
            ...t,
            authorUsername: t.authorId,
            text: null,
            since: new Date(0),
            scores: { nudity: 0.95 },
            reports: [],
            links: [],
          }
        : null
    },
    async findTarget(type, id) {
      const t = find(type, id)
      return t ? { authorId: t.authorId, status: t.status, photoId: t.photoId } : null
    },
    async setPhotoStatus(photoId, status) {
      find('photo', photoId)!.status = status
    },
    async setCommentStatus(commentId, status) {
      find('comment', commentId)!.status = status
    },
    async resolveReports(type, id, at) {
      for (const r of reports) if (r.targetType === type && r.targetId === id && !r.resolvedAt) r.resolvedAt = at
    },
    async publishedCount(userId) {
      return targets.filter((t) => t.targetType === 'photo' && t.authorId === userId && t.status === 'published').length
    },
    async removeSocialLink(userId, platform) {
      const i = links.findIndex((l) => l.userId === userId && l.platform === platform)
      return i < 0 ? null : links.splice(i, 1)[0]!.handle
    },
    async recordSanction(sanction) {
      sanctions.push(sanction)
      return `sanction-${sanctions.length}`
    },
    async accountIdentities(userId) {
      return identities.get(userId) ?? { email: null, oauth: [] }
    },
    async banAccount(userId) {
      find('profile', userId)!.status = 'banned'
    },
    async recordBannedIdentity(row) {
      bannedRows.push(row)
    },
    async liftBan(userId, _at, by) {
      find('profile', userId)!.status = 'active'
      for (const s of sanctions) if (s.userId === userId && s.type === 'ban') s.liftedBy = by
      bannedRows.splice(0, bannedRows.length)
    },
    async suspendAccount(userId, until) {
      find('profile', userId)!.status = 'suspended'
      suspended.set(userId, until)
    },
    async liftSuspension(userId, _at, by) {
      find('profile', userId)!.status = 'active'
      suspended.delete(userId)
      for (const s of sanctions) if (s.userId === userId && s.type === 'suspension') s.liftedBy = by
    },
    async writeAudit(entry) {
      audit.push(entry)
    },
  }
  return { repo, targets, reports, audit, links, sanctions, suspended, identities, bannedRows }
}
