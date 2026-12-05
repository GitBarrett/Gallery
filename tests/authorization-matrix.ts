// Route inventory of the authorization matrix (08-securite.md § 4 and annexe B, T-18a): every route file of
// server/api and server/routes/auth, its access and its row of annexe B. Deny by default: a route missing here fails
// tests/architecture.test.ts, and tests/api/authorization-matrix.test.ts calls each one as a visitor and as a member.
// `member`: a session is required (`requireContext`, 401 without); the use case then declares the rest (own
// resources, `notSanctioned`, `requireVerified`, `requireRole`…). `public`: open to visitors. `staff`: a session
// too, then `requireStaff` (403 for a member, T-18b). `staff_mfa`: `requireRole(moderator)`, 403 before the TOTP; `admin`:
// `requireRole(admin)` and, for the sensitive actions, a reauthentication < 5 min (T-18c). The owner column
// joins with the first shared resources (T-21). `member_reauth`: a session, then a reauthentication < 5 min
// (`requireReauth`, 403 `reauth_required` without; T-55a).

export type Access = 'public' | 'member' | 'member_reauth' | 'staff' | 'staff_mfa' | 'admin'

// `sanctioned`: 403 `suspended` for a suspended member (annexe B, column « Suspendu », T-57f): posting, liking,
// commenting, reporting. Every other member route stays open to them.
export const ROUTES: Record<string, { access: Access; row: string; sanctioned?: true }> = {
  'GET /api/health': { access: 'public', row: 'Lectures publiques' },
  'GET /api/settings/public': { access: 'public', row: 'Lectures publiques' },
  'GET /api/game-versions': { access: 'public', row: 'Lectures publiques' },
  'GET /api/photos': { access: 'public', row: 'Lectures publiques' },
  'GET /api/home': { access: 'public', row: 'Lectures publiques' },
  'GET /api/search': { access: 'public', row: 'Lectures publiques' },
  'GET /api/photos/[id]': { access: 'public', row: 'Lectures publiques' },
  'GET /api/photos/[id]/related': { access: 'public', row: 'Lectures publiques' },
  'GET /api/tags/suggest': { access: 'public', row: 'Lectures publiques' },
  'GET /api/zones': { access: 'public', row: 'Lectures publiques' },
  'GET /api/zones/suggest': { access: 'public', row: 'Lectures publiques' },
  'POST /api/waitlist': { access: 'public', row: 'Auth sans session' },
  'GET /api/usernames/[name]/availability': { access: 'public', row: 'Lectures publiques' },
  'GET /api/users/[username]': { access: 'public', row: 'Lectures publiques' },
  'POST /api/auth/signup': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/signin': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/signout': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/verify-email': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/email/confirm': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/deletion/cancel': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/password/forgot': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/password/reset': { access: 'public', row: 'Auth sans session' },
  'GET /api/auth/oauth/pending': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/oauth/complete': { access: 'public', row: 'Auth sans session' },
  'GET /auth/[provider]': { access: 'public', row: 'Auth sans session' },
  'GET /auth/[provider]/callback': { access: 'public', row: 'Auth sans session' },
  'POST /api/auth/resend-verification': { access: 'member', row: 'Compte' },
  'POST /api/auth/reauth': { access: 'member', row: 'Compte' },
  'POST /api/auth/mfa/setup': { access: 'staff', row: '`POST /api/auth/mfa/*`' },
  'POST /api/auth/mfa/verify': { access: 'staff', row: '`POST /api/auth/mfa/*`' },
  'POST /api/auth/mfa/challenge': { access: 'staff', row: '`POST /api/auth/mfa/*`' },
  'GET /api/admin/moderation/queue': { access: 'staff_mfa', row: '`/api/admin/moderation/*`' },
  'POST /api/admin/moderation/decisions': { access: 'staff_mfa', row: '`/api/admin/moderation/*`' },
  'GET /api/admin/moderation/photos/[id]': { access: 'staff_mfa', row: '`/api/admin/moderation/*`' },
  'POST /api/admin/moderation/undo': { access: 'staff_mfa', row: '`/api/admin/moderation/*`' },
  'POST /api/admin/moderation/remove-link': { access: 'staff_mfa', row: '`/api/admin/moderation/*`' },
  'POST /api/admin/moderation/sanctions': { access: 'staff_mfa', row: '`/api/admin/moderation/*`' },
  'POST /api/admin/moderation/sanctions/lift': { access: 'staff_mfa', row: '`/api/admin/moderation/*`' },
  'GET /api/admin/game-versions': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'POST /api/admin/game-versions': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'PATCH /api/admin/game-versions/[slug]': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'DELETE /api/admin/game-versions/[slug]': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'GET /api/admin/zones/review': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'POST /api/admin/zones/merge': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'POST /api/admin/zones': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'POST /api/admin/moderation/ban': { access: 'admin', row: '`/api/admin/sanctions/*` (bannissement, levée)' },
  'POST /api/admin/moderation/ban/lift': { access: 'admin', row: '`/api/admin/sanctions/*` (bannissement, levée)' },
  'GET /api/admin/users': { access: 'staff_mfa', row: '`/api/admin/moderation/*`' },
  'GET /api/admin/settings': { access: 'admin', row: '`/api/admin/users/{id}/role`, `/settings`, `/legal`' },
  'PATCH /api/admin/settings': { access: 'admin', row: '`/api/admin/users/{id}/role`, `/settings`, `/legal`' },
  'GET /api/admin/audit': { access: 'admin', row: '`/api/admin/users/{id}/role`, `/settings`, `/legal`' },
  'POST /api/admin/invites': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'GET /api/admin/waitlist': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'POST /api/admin/waitlist/[id]/promote': { access: 'admin', row: '`/api/admin/game-versions/*`, `/zones/*`' },
  'PATCH /api/admin/users/[id]/role': { access: 'admin', row: '`/api/admin/users/{id}/role`, `/settings`, `/legal`' },
  'POST /api/admin/users/[id]/mfa-reset': {
    access: 'admin',
    row: '`/api/admin/users/{id}/role`, `/settings`, `/legal`',
  },
  'GET /api/me': { access: 'member', row: 'Compte' },
  'PATCH /api/me': { access: 'member', row: 'Compte' },
  'GET /api/me/account': { access: 'member', row: 'Compte' },
  'POST /api/me/email': { access: 'member', row: 'Compte' },
  'POST /api/me/password': { access: 'member', row: 'Compte' },
  'POST /api/me/deletion': { access: 'member_reauth', row: 'Compte' },
  'DELETE /api/me/oauth/[provider]': { access: 'member', row: 'Compte' },
  'GET /api/me/photos': { access: 'member', row: 'Compte' },
  'GET /api/me/photos/[id]': { access: 'member', row: 'Compte' },
  'POST /api/me/avatar-upload-url': {
    access: 'member',
    row: '`POST /api/me/avatar-upload-url`, `avatar/complete`',
    sanctioned: true,
  },
  'POST /api/me/avatar/complete': {
    access: 'member',
    row: '`POST /api/me/avatar-upload-url`, `avatar/complete`',
    sanctioned: true,
  },
  'GET /api/me/sessions': { access: 'member', row: 'Compte' },
  'DELETE /api/me/sessions/[id]': { access: 'member', row: 'Compte' },
  'POST /api/me/sessions/revoke-others': { access: 'member', row: 'Compte' },
  'GET /api/me/social-links': { access: 'member', row: '`GET/PUT /api/me/social-links`' },
  'PUT /api/me/social-links': { access: 'member', row: '`GET/PUT /api/me/social-links`' },
  // The member's own notifications only (another's: 404), verified or not
  'GET /api/notifications': { access: 'member', row: '`/api/notifications*`' },
  'POST /api/reports': { access: 'member', row: '`POST /api/reports`', sanctioned: true },
  // Bug reports (US-60, T-54a): open to visitors (cant_sign_in only) and verified members (including suspended)
  'POST /api/bug-reports': { access: 'public', row: '`GET /api/bug-reports/status`, `POST /api/bug-reports`' },
  'GET /api/bug-reports/status': { access: 'public', row: '`GET /api/bug-reports/status`, `POST /api/bug-reports`' },
  'GET /api/admin/bug-reports': { access: 'admin', row: '`/api/admin/users/{id}/role`, `/settings`, `/legal`' },
  'POST /api/admin/bug-reports/[id]/spam': {
    access: 'admin',
    row: '`/api/admin/users/{id}/role`, `/settings`, `/legal`',
  },
  'GET /api/notifications/unread-count': { access: 'member', row: '`/api/notifications*`' },
  'POST /api/notifications/[id]/read': { access: 'member', row: '`/api/notifications*`' },
  'POST /api/notifications/read-all': { access: 'member', row: '`/api/notifications*`' },
  // requireVerified + notSanctioned in the use cases (403 unverified or suspended), the owner's capture only (404)
  'POST /api/photos/upload-url': {
    access: 'member',
    row: '`POST /api/photos/upload-url`, `/complete`',
    sanctioned: true,
  },
  'POST /api/photos/[id]/complete': {
    access: 'member',
    row: '`POST /api/photos/upload-url`, `/complete`',
    sanctioned: true,
  },
  'PATCH /api/photos/[id]': { access: 'member', row: '`PATCH /api/photos/{id}`', sanctioned: true },
  'POST /api/photos/[id]/download': { access: 'member', row: '`POST /api/photos/{id}/download`' },
  'GET /api/photos/[id]/comments': { access: 'public', row: 'Lectures publiques' },
  'GET /api/users/[username]/photos': { access: 'public', row: 'Lectures publiques' },
  'POST /api/photos/[id]/comments': {
    access: 'member',
    row: '`POST /api/photos/{id}/comments`',
    sanctioned: true,
  },
  'PATCH /api/comments/[id]': { access: 'member', row: '`PATCH /api/comments/{id}`', sanctioned: true },
  'DELETE /api/comments/[id]': { access: 'member', row: '`DELETE /api/comments/{id}`' },
  'PUT /api/comments/[id]/like': { access: 'member', row: '`PUT/DELETE /api/comments/{id}/like`', sanctioned: true },
  'DELETE /api/comments/[id]/like': { access: 'member', row: '`PUT/DELETE /api/comments/{id}/like`', sanctioned: true },
  'GET /api/photos/[id]/like': { access: 'member', row: '`GET/PUT/DELETE /api/photos/{id}/like`' },
  'PUT /api/photos/[id]/like': {
    access: 'member',
    row: '`GET/PUT/DELETE /api/photos/{id}/like`',
    sanctioned: true,
  },
  'DELETE /api/photos/[id]/like': {
    access: 'member',
    row: '`GET/PUT/DELETE /api/photos/{id}/like`',
    sanctioned: true,
  },
  'DELETE /api/photos/[id]': { access: 'member', row: '`DELETE /api/photos/{id}`' },
}

/** `server/api/me/sessions/[id].delete.ts` → `DELETE /api/me/sessions/[id]` (Nitro file routing). */
export function routeOf(file: string): string {
  const [, dir, rest] = file.replace(/\\/g, '/').match(/server\/(api|routes)\/(.+)\.ts$/)!
  const [path, method] = rest!.split(/\.(?=[a-z]+$)/)
  const url = `${dir === 'api' ? '/api' : ''}/${path!.replace(/\/?index$/, '')}`
  return `${method!.toUpperCase()} ${url}`
}
