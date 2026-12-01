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
