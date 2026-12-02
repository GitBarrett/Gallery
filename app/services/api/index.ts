// Typed API client (10-clean-architecture.md § Front): the only caller of /api. Responses are checked against
// shared/contracts; errors become an ApiError carrying the stable code and the correlation id of the server.
import type { FetchError } from 'ofetch'
import { z } from '~~/shared/contracts/zod'
import { ErrorResponse, type ErrorCode } from '~~/shared/contracts/errors'
import { HealthResponse } from '~~/shared/contracts/health'
import { NotificationsResponse, UnreadCountResponse } from '~~/shared/contracts/notifications'
import {
  AdminGameVersionsResponse,
  CustomZonesResponse,
  GameVersionsResponse,
  TagSuggestResponse,
  ZoneSuggestResponse,
  type CreateGameVersionBody,
  type CreateZoneBody,
  type MergeZoneBody,
  type UpdateGameVersionBody,
} from '~~/shared/contracts/catalog'
import {
  AvatarUploadUrlResponse,
  HomeResponse,
  type CompleteUploadBody,
  CompleteUploadResponse,
  DownloadResponse,
  LikeResponse,
  MyPhotoResponse,
  MyPhotosResponse,
  PhotoResponse,
  type PhotosQuery,
  PhotosResponse,
  RelatedResponse,
  type SearchQuery,
  SearchResponse,
  type UpdatePhotoBody,
  type UploadUrlBody,
  UploadUrlResponse,
} from '~~/shared/contracts/photos'
import { type CommentBody, CommentEdited, CommentItem, CommentsResponse } from '~~/shared/contracts/comments'
import { PublicSettings } from '~~/shared/contracts/settings'
import {
  AccountResponse,
  type EmailChangeBody,
  type ForgotPasswordBody,
  MeResponse,
  type MeUpdateBody,
  type OAuthCompleteBody,
  OAuthPendingResponse,
  ProfileResponse,
  type ResendVerificationBody,
  type ResetPasswordBody,
  type ChangePasswordBody,
  SessionsResponse,
  SocialLinksBody,
  type SigninBody,
  type SignupBody,
  UsernameAvailabilityResponse,
  type VerifyEmailBody,
  type WaitlistBody,
  MfaSetupResponse,
  MfaVerifyResponse,
  type MfaCodeBody,
  type ReauthBody,
} from '~~/shared/contracts/auth'
import {
  AdminSettingsResponse,
  AdminUser,
  AdminUsersResponse,
  type AuditQuery,
  AuditResponse,
  type UpdateSettingBody,
  type AdminInviteBody,
  AdminInviteResponse,
  WaitlistListResponse,
} from '~~/shared/contracts/admin'
import {
  QueueItem,
  QueueResponse,
  type DecisionBody,
  type BanBody,
  type LiftBody,
  type RemoveLinkBody,
  type SanctionBody,
  type UndoBody,
} from '~~/shared/contracts/moderation'
import type { ReportBody } from '~~/shared/contracts/reports'
import { AdminBugReportsResponse, BugReportResponse, BugReportStatusResponse } from '~~/shared/contracts/feedback'

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    readonly correlationId?: string,
    /** `{ field, reason }` of a VALIDATION_FAILED, `{ reason }` of a FORBIDDEN, `{ retryAfterSeconds }` of a RATE_LIMITED… */
    readonly details?: { field?: string; reason?: string; retryAfterSeconds?: number },
  ) {
    super(code)
    this.name = 'ApiError'
  }
}

type Options = NonNullable<Parameters<typeof $fetch>[1]>

// `fetch`: useRequestFetch() for a read that needs the visitor's cookies during SSR (plain $fetch drops them)
export async function call<S extends z.ZodType>(
  path: string,
  schema: S,
  options: Options = {},
  fetch: typeof $fetch = $fetch,
): Promise<z.infer<S>> {
  let body: unknown
  try {
    // Idempotent requests are retried once by $fetch; not on 409 (conflict) nor 429 (wait for Retry-After)
    body = await fetch(path, { retryStatusCodes: [408, 500, 502, 503, 504], ...options })
  } catch (error) {
    const response = ErrorResponse.safeParse((error as FetchError).data)
    const status = (error as FetchError).statusCode ?? 0
    throw response.success
      ? new ApiError(
          response.data.error.code,
          status,
          response.data.error.correlationId,
          response.data.error.details as ApiError['details'],
        )
      : new ApiError('INTERNAL', status)
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new ApiError('INTERNAL', 200)
  return parsed.data
}

/** i18n key of the message to show for any error thrown by the client (`errors.<CODE>`). */
export const errorMessageKey = (error: unknown) => `errors.${error instanceof ApiError ? error.code : 'INTERNAL'}`

export const api = {
  health: () => call('/api/health', HealthResponse),
  publicSettings: (fetch?: typeof $fetch) => call('/api/settings/public', PublicSettings, {}, fetch),
  // 204 without body (US-01.2, US-56.4: the same answer whatever the email)
  signup: (body: SignupBody) => call('/api/auth/signup', z.unknown(), { method: 'POST', body }),
  waitlist: (body: WaitlistBody) => call('/api/waitlist', z.unknown(), { method: 'POST', body }),
  // 204, the session cookie is set (US-03.1)
  signin: (body: SigninBody) => call('/api/auth/signin', z.unknown(), { method: 'POST', body }),
  signout: () => call('/api/auth/signout', z.unknown(), { method: 'POST' }),
  me: (fetch?: typeof $fetch) => call('/api/me', MeResponse, {}, fetch),
  // 204: email verified and session opened (US-01.4, Q44)
  verifyEmail: (body: VerifyEmailBody) => call('/api/auth/verify-email', z.unknown(), { method: 'POST', body }),
  resendVerification: (body: ResendVerificationBody) =>
    call('/api/auth/resend-verification', z.unknown(), { method: 'POST', body }),
  // 204 whatever the email (US-04.1, US-04.4)
  forgotPassword: (body: ForgotPasswordBody) =>
    call('/api/auth/password/forgot', z.unknown(), { method: 'POST', body }),
  // 204: password changed, every session ended, a new one opened (US-04.3)
  resetPassword: (body: ResetPasswordBody) => call('/api/auth/password/reset', z.unknown(), { method: 'POST', body }),
  // US-07.3: 400 VALIDATION_FAILED field currentPassword (wrong, none) or password, 429 after 5 wrong old passwords
  changePassword: (body: ChangePasswordBody) => call('/api/me/password', z.unknown(), { method: 'POST', body }),
  // US-82: identifiers as stored; PUT replaces the list, 400 VALIDATION_FAILED field = the network, 429 after 20 / h
  socialLinks: () => call('/api/me/social-links', SocialLinksBody),
  // US-07.2: email of the account; the change sends a link (204 even for another account's address), 429 after 3 / h
  account: () => call('/api/me/account', AccountResponse),
  changeEmail: (body: EmailChangeBody) => call('/api/me/email', z.unknown(), { method: 'POST', body }),
  // US-07.4: 403 FORBIDDEN reason last_sign_in_method, 404 when not linked
  unlinkOAuth: (provider: 'google' | 'battlenet') =>
    call(`/api/me/oauth/${provider}`, z.unknown(), { method: 'DELETE' }),
  confirmEmail: (body: VerifyEmailBody) => call('/api/auth/email/confirm', z.unknown(), { method: 'POST', body }),
  // Account deletion (US-09.1, US-09.4)
  deleteAccount: () => call('/api/me/deletion', z.unknown(), { method: 'POST' }),
  cancelDeletion: (body: VerifyEmailBody) => call('/api/auth/deletion/cancel', z.unknown(), { method: 'POST', body }),
  setSocialLinks: (body: SocialLinksBody) => call('/api/me/social-links', z.unknown(), { method: 'PUT', body }),
  // public profile (US-05.3); 404 NOT_FOUND for an unknown, banned or deleted account
  profile: (username: string, fetch?: typeof $fetch) =>
    call(`/api/users/${encodeURIComponent(username)}`, ProfileResponse, {}, fetch),
  // US-05.1, US-05.4: 409 CONFLICT when taken, 429 RATE_LIMITED within 30 days of the last change
  updateMe: (body: MeUpdateBody) => call('/api/me', MeResponse, { method: 'PATCH', body }),
  // US-05.2: why a username cannot be used
  usernameAvailability: (name: string) =>
    call(`/api/usernames/${encodeURIComponent(name)}/availability`, UsernameAvailabilityResponse),
  sessions: () => call('/api/me/sessions', SessionsResponse),
  // 204 (US-03.8, US-03.9)
  revokeSession: (id: string) => call(`/api/me/sessions/${id}`, z.unknown(), { method: 'DELETE' }),
  revokeOtherSessions: () => call('/api/me/sessions/revoke-others', z.unknown(), { method: 'POST' }),
  // identity back from the provider, waiting for its account or its link (US-02.1, US-02.3); 404 once gone
  oauthPending: () => call('/api/auth/oauth/pending', OAuthPendingResponse),
  // 204: account created and session opened (US-02.1)
  completeOAuth: (body: OAuthCompleteBody) => call('/api/auth/oauth/complete', z.unknown(), { method: 'POST', body }),
  // Quest log and bell (US-35.1, US-35.3); 404 for another member's notification
  notifications: () => call('/api/notifications', NotificationsResponse),
  unreadCount: () => call('/api/notifications/unread-count', UnreadCountResponse),
  markNotificationRead: (id: string) => call(`/api/notifications/${id}/read`, z.unknown(), { method: 'POST' }),
  markAllNotificationsRead: () => call('/api/notifications/read-all', z.unknown(), { method: 'POST' }),
  // « My captures » (US-14.4): every status, 30 per page
  myPhotos: (cursor?: string) => call('/api/me/photos', MyPhotosResponse, { query: cursor ? { cursor } : {} }),
  // Grids (US-20.1): published captures by pages of 30; 404 NOT_FOUND for an unknown or archived version
  photos: (query: Partial<PhotosQuery>, fetch?: typeof $fetch) => call('/api/photos', PhotosResponse, { query }, fetch),
  // Photo page (US-25.1): 404 NOT_FOUND for a capture that is not published
  photo: (id: string, fetch?: typeof $fetch) => call(`/api/photos/${id}`, PhotoResponse, {}, fetch),
  // Previous / next and the « More from » block of a photo page (US-67.2, US-70.1, US-70.2)
  related: (id: string, fetch?: typeof $fetch) => call(`/api/photos/${id}/related`, RelatedResponse, {}, fetch),
  // Search (US-21): a page of captures, the corrected query (a typo) or what to offer when nothing is found
  search: (query: Partial<SearchQuery>, fetch?: typeof $fetch) => call('/api/search', SearchResponse, { query }, fetch),
  // The captures of a profile (US-05.3): public ones, newest first, by pages of 30
  userPhotos: (username: string, cursor?: string, fetch?: typeof $fetch) =>
    call(
      `/api/users/${encodeURIComponent(username)}/photos`,
      PhotosResponse,
      { query: cursor ? { cursor } : {} },
      fetch,
    ),
  // Comments (US-31): newest first by pages; 400 text out of the rules or Turnstile asked, 403, 429
  comments: (photoId: string, cursor?: string, fetch?: typeof $fetch) =>
    call(`/api/photos/${photoId}/comments`, CommentsResponse, { query: cursor ? { cursor } : {} }, fetch),
  postComment: (photoId: string, body: CommentBody) =>
    call(`/api/photos/${photoId}/comments`, CommentItem, { method: 'POST', body }),
  editComment: (id: string, body: string) =>
    call(`/api/comments/${id}`, CommentEdited, { method: 'PATCH', body: { body } }),
  deleteComment: (id: string) => call(`/api/comments/${id}`, z.unknown(), { method: 'DELETE' }),
  // Likes (US-30): the member's state (never cached), like and unlike; 403 own capture, 429 past 120 in an hour
  likeState: (photoId: string) => call(`/api/photos/${photoId}/like`, LikeResponse),
  like: (photoId: string) => call(`/api/photos/${photoId}/like`, LikeResponse, { method: 'PUT' }),
  unlike: (photoId: string) => call(`/api/photos/${photoId}/like`, LikeResponse, { method: 'DELETE' }),
  // HD download (US-23): a URL of the original for 5 min; 401 for a visitor, 429 past 100 in an hour
  download: (photoId: string) => call(`/api/photos/${photoId}/download`, DownloadResponse, { method: 'POST' }),
  // The home (US-24, US-70.4): hero, capture of the week, latest captures
  home: (fetch?: typeof $fetch) => call('/api/home', HomeResponse, {}, fetch),
  // Upload form (US-10, US-11): catalogue reads, then the presigned URL and the completion (03 § Pipeline image)
  gameVersions: (fetch?: typeof $fetch) => call('/api/game-versions', GameVersionsResponse, {}, fetch),
  suggestTags: (q: string) => call('/api/tags/suggest', TagSuggestResponse, { query: { q } }),
  suggestZones: (q: string) => call('/api/zones/suggest', ZoneSuggestResponse, { query: { q } }),
  uploadUrl: (body: UploadUrlBody) => call('/api/photos/upload-url', UploadUrlResponse, { method: 'POST', body }),
  // Idempotent on the server: a retry after a lost answer completes once
  completeUpload: (photoId: string, body: CompleteUploadBody) =>
    call(`/api/photos/${photoId}/complete`, CompleteUploadResponse, {
      method: 'POST',
      body,
      headers: { 'idempotency-key': photoId },
    }),
  // Edit and deletion of one's own capture (US-12.1, US-12.2)
  myPhoto: (id: string) => call(`/api/me/photos/${id}`, MyPhotoResponse),
  updatePhoto: (id: string, body: UpdatePhotoBody) => call(`/api/photos/${id}`, z.unknown(), { method: 'PATCH', body }),
  deletePhoto: (id: string) => call(`/api/photos/${id}`, z.unknown(), { method: 'DELETE' }),
  // New avatar (US-07.6): a square file of 2 MB at most, put, then 204 once sent to moderation; 429 after 10 a day
  avatarUploadUrl: (body: UploadUrlBody) =>
    call('/api/me/avatar-upload-url', AvatarUploadUrlResponse, { method: 'POST', body }),
  completeAvatar: (version: string) =>
    call('/api/me/avatar/complete', z.unknown(), { method: 'POST', body: { version } }),
  // MFA setup (US-55.2): POST to get secret + QR URI, then POST the first code to get 10 recovery codes shown once
  mfaSetup: () => call('/api/auth/mfa/setup', MfaSetupResponse, { method: 'POST', body: {} }),
  mfaVerify: (body: MfaCodeBody) => call('/api/auth/mfa/verify', MfaVerifyResponse, { method: 'POST', body }),
  // MFA challenge (US-55.2, US-55.5): 204 on success, session becomes verified
  mfaChallenge: (body: MfaCodeBody) => call('/api/auth/mfa/challenge', z.unknown(), { method: 'POST', body }),
  // Reauthentication before a sensitive action (US-55.4): 204, valid 5 min
  reauth: (body: ReauthBody) => call('/api/auth/reauth', z.unknown(), { method: 'POST', body }),
  // Administration (US-55): account search, role (US-55.1), TOTP reset of a staff member (US-55.5)
  adminUsers: (q: string) => call('/api/admin/users', AdminUsersResponse, { query: { q } }),
  adminSetRole: (id: string, role: AdminUser['role']) =>
    call(`/api/admin/users/${id}/role`, AdminUser, { method: 'PATCH', body: { role } }),
  adminResetMfa: (id: string) => call(`/api/admin/users/${id}/mfa-reset`, z.unknown(), { method: 'POST' }),
  // Admin settings and audit log (US-56, US-58.2)
  adminSettings: (fetch?: typeof $fetch) => call('/api/admin/settings', AdminSettingsResponse, {}, fetch),
  adminUpdateSetting: (body: UpdateSettingBody) => call('/api/admin/settings', z.unknown(), { method: 'PATCH', body }),
  adminAudit: (query: Partial<AuditQuery> = {}, fetch?: typeof $fetch) =>
    call('/api/admin/audit', AuditResponse, { query }, fetch),
  // Admin invites & waitlist (US-56.4, US-56.5)
  adminInvite: (body: AdminInviteBody) => call('/api/admin/invites', AdminInviteResponse, { method: 'POST', body }),
  adminWaitlist: (fetch?: typeof $fetch) => call('/api/admin/waitlist', WaitlistListResponse, {}, fetch),
  adminPromoteWaitlist: (id: string) =>
    call(`/api/admin/waitlist/${id}/promote`, AdminInviteResponse, { method: 'POST' }),
  // Moderation (US-52.1, US-52.2): the queue, then a reasoned decision (204)
  moderationQueue: () => call('/api/admin/moderation/queue', QueueResponse),
  moderationDecide: (body: DecisionBody) =>
    call('/api/admin/moderation/decisions', z.unknown(), { method: 'POST', body }),
  // Email appeal (US-52.6): a capture by its identifier, then the undo of its removal (204)
  moderationCapture: (id: string) => call(`/api/admin/moderation/photos/${id}`, QueueItem),
  moderationUndo: (body: UndoBody) => call('/api/admin/moderation/undo', z.unknown(), { method: 'POST', body }),
  // An abusive social link removed (US-82.6): 204
  moderationRemoveLink: (body: RemoveLinkBody) =>
    call('/api/admin/moderation/remove-link', z.unknown(), { method: 'POST', body }),
  // Sanctions (US-53.1): a warning or a suspension, a suspension lifted (204)
  moderationSanction: (body: SanctionBody) =>
    call('/api/admin/moderation/sanctions', z.unknown(), { method: 'POST', body }),
  moderationLift: (body: LiftBody) =>
    call('/api/admin/moderation/sanctions/lift', z.unknown(), { method: 'POST', body }),
  // A ban and its lift (US-53.3, US-53.4): an admin after a reauthentication (204)
  moderationBan: (body: BanBody) => call('/api/admin/moderation/ban', z.unknown(), { method: 'POST', body }),
  moderationLiftBan: (body: LiftBody) => call('/api/admin/moderation/ban/lift', z.unknown(), { method: 'POST', body }),
  // Report of a capture, comment or profile (US-51.1): 204, also when already reported
  report: (body: ReportBody) => call('/api/reports', z.unknown(), { method: 'POST', body }),
  // Catalogue of the administration (US-54, US-57.1): game versions and the zones typed freely
  adminGameVersions: (fetch?: typeof $fetch) => call('/api/admin/game-versions', AdminGameVersionsResponse, {}, fetch),
  adminCreateGameVersion: (body: CreateGameVersionBody) =>
    call('/api/admin/game-versions', z.unknown(), { method: 'POST', body }),
  adminUpdateGameVersion: (slug: string, body: UpdateGameVersionBody) =>
    call(`/api/admin/game-versions/${encodeURIComponent(slug)}`, z.unknown(), { method: 'PATCH', body }),
  adminDeleteGameVersion: (slug: string) =>
    call(`/api/admin/game-versions/${encodeURIComponent(slug)}`, z.unknown(), { method: 'DELETE' }),
  adminCustomZones: (fetch?: typeof $fetch) => call('/api/admin/zones/review', CustomZonesResponse, {}, fetch),
  adminMergeZone: (body: MergeZoneBody) => call('/api/admin/zones/merge', z.unknown(), { method: 'POST', body }),
  adminCreateZone: (body: CreateZoneBody) => call('/api/admin/zones', z.unknown(), { method: 'POST', body }),
  // Bug reports (US-60)
  bugReportStatus: () => call('/api/bug-reports/status', BugReportStatusResponse),
  submitBugReport: (body: FormData) => call('/api/bug-reports', BugReportResponse, { method: 'POST', body }),
  adminBugReports: (fetch?: typeof $fetch) => call('/api/admin/bug-reports', AdminBugReportsResponse, {}, fetch),
  adminMarkBugReportSpam: (id: string) => call(`/api/admin/bug-reports/${id}/spam`, z.unknown(), { method: 'POST' }),
}
