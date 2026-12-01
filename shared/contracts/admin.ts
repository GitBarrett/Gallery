import { z } from './zod'

const Role = z.enum(['user', 'moderator', 'admin'])

/** An account in the administration (`/api/admin/users`, US-55). */
export const AdminUser = z.strictObject({ id: z.uuid(), username: z.string(), role: Role, status: z.string() })
export type AdminUser = z.infer<typeof AdminUser>

/** GET /api/admin/users?q=: accounts whose username starts with `q` (staff after the TOTP). */
export const AdminUsersQuery = z.strictObject({ q: z.string().trim().min(1).max(64) })
export const AdminUsersResponse = z.strictObject({ items: z.array(AdminUser) })
export type AdminUsersResponse = z.infer<typeof AdminUsersResponse>

/** Target account of /api/admin/users/{id}/*. */
export const AdminUserParams = z.strictObject({ id: z.uuid() })

/** PATCH /api/admin/users/{id}/role (US-55.1, US-55.3): admin, TOTP and reauthentication < 5 min. */
export const SetRoleBody = z.strictObject({ role: Role })
export type SetRoleBody = z.infer<typeof SetRoleBody>

export const AdminSettingsResponse = z.strictObject({
  settings: z.record(z.string(), z.unknown()),
})
export type AdminSettingsResponse = z.infer<typeof AdminSettingsResponse>

export const UpdateSettingBody = z.strictObject({
  key: z.string().min(1).max(80),
  value: z.unknown(),
})
export type UpdateSettingBody = z.infer<typeof UpdateSettingBody>

export const AuditQuery = z.strictObject({
  actorId: z.uuid().optional(),
  action: z.string().max(80).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
})
export type AuditQuery = z.infer<typeof AuditQuery>

export const AuditResponse = z.strictObject({
  entries: z.array(
    z.strictObject({
      id: z.uuid(),
      actorId: z.uuid().nullable(),
      action: z.string(),
      targetType: z.string(),
      targetId: z.string(),
      before: z.unknown().nullable(),
      after: z.unknown().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
})
export type AuditResponse = z.infer<typeof AuditResponse>

/** POST /api/admin/invites (US-56.5): invite an email for 14 days. */
export const AdminInviteBody = z.strictObject({
  email: z.email().max(254),
  locale: z.enum(['en', 'fr']).default('en'),
})
export type AdminInviteBody = z.infer<typeof AdminInviteBody>

export const AdminInviteResponse = z.strictObject({
  id: z.uuid(),
  expiresAt: z.iso.datetime(),
})
export type AdminInviteResponse = z.infer<typeof AdminInviteResponse>

export const WaitlistListResponse = z.strictObject({
  entries: z.array(
    z.strictObject({
      id: z.uuid(),
      email: z.string(),
      locale: z.enum(['en', 'fr']),
      createdAt: z.iso.datetime(),
    }),
  ),
})
export type WaitlistListResponse = z.infer<typeof WaitlistListResponse>

export const PromoteWaitlistParams = z.strictObject({ id: z.uuid() })
