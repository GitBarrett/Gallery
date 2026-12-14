// Typed API client (10-clean-architecture.md § Front): the only caller of /api. Responses are typed by shared/contracts
// but not parsed again in the browser (Q113 option 3, T-57i: zod stays out of the JavaScript budget; the server
// validates every input, and its own responses come from typed mappers); errors become an ApiError carrying the
// stable code and the correlation id of the server.
import type { FetchError } from 'ofetch'
import type { ErrorCode, ErrorResponse } from '~~/shared/contracts/errors'
import type { HealthResponse } from '~~/shared/contracts/health'
import type { NotificationsResponse, UnreadCountResponse } from '~~/shared/contracts/notifications'
import type {
  AdminGameVersionsResponse,
  CustomZonesResponse,
  GameVersionsResponse,
  TagSuggestResponse,
  ZoneSuggestResponse,
  ZonesResponse,
  CreateGameVersionBody,
  CreateZoneBody,
  MergeZoneBody,
  UpdateGameVersionBody,
} from '~~/shared/contracts/catalog'
import type {
  AvatarUploadUrlResponse,
  HomeResponse,
  CompleteUploadBody,
  CompleteUploadResponse,
  DownloadResponse,
  LikeResponse,
  MyPhotoResponse,
  MyPhotosResponse,
  PhotoResponse,
  PhotosQuery,
  PhotosResponse,
  RelatedResponse,
  SearchQuery,
  SearchResponse,
  SetQuestHighlightBody,
  UpdatePhotoBody,
  UploadUrlBody,
  UploadUrlResponse,
} from '~~/shared/contracts/photos'
import type { CommentBody, CommentEdited, CommentItem, CommentsResponse } from '~~/shared/contracts/comments'
import type { PublicSettings } from '~~/shared/contracts/settings'
import type {
  CreateDonationBody,
  DonationCheckoutResponse,
  DonationStatusResponse,
  MyDonationsResponse,
} from '~~/shared/contracts/donations'
import type { LeaderboardQuery, LeaderboardResponse } from '~~/shared/contracts/leaderboard'
import type { AchievementsResponse } from '~~/shared/contracts/achievements'
import type {
  ActiveSecretQuestResponse,
  AddSecretStepBody,
  AdminSecretQuestView,
  CreateSecretQuestBody,
  HallOfSeekersResponse,
  SecretAttemptBody,
  SecretAttemptResponse,
  SecretLandmarkResponse,
  SetSecretQuestStatusBody,
  SetSecretQuestTextsBody,
} from '~~/shared/contracts/secrets'
import type {
  CancelContestBody,
  ContestEligibilityResponse,
  ContestEntriesResponse,
  ContestSummary,
  ContestWinnerForPhotoResponse,
  ContestsListResponse,
  CreateContestBody,
  SubmitContestEntryBody,
  UpdateContestBody,
} from '~~/shared/contracts/contests'
import type {
  AddCollectionPhotoBody,
  CollectionDetailResponse,
  CollectionsResponse,
  CollectionSummary,
  CreateCollectionBody,
  FollowingFeedResponse,
  FollowStateResponse,
  UpdateCollectionBody,
} from '~~/shared/contracts/social'
import type {
  AccountResponse,
  EmailChangeBody,
  ForgotPasswordBody,
  MeResponse,
  MeUpdateBody,
  OAuthCompleteBody,
  OAuthPendingResponse,
  ProfileResponse,
  ResendVerificationBody,
  ResetPasswordBody,
  ChangePasswordBody,
  SessionsResponse,
  SocialLinksBody,
  SigninBody,
  SignupBody,
  UsernameAvailabilityResponse,
  VerifyEmailBody,
  WaitlistBody,
  MfaSetupResponse,
  MfaVerifyResponse,
  MfaCodeBody,
  ReauthBody,
} from '~~/shared/contracts/auth'
import type {
  AdminSettingsResponse,
  AdminUser,
  AdminUsersResponse,
  AuditQuery,
  AuditResponse,
  UpdateSettingBody,
  AdminInviteBody,
  AdminInviteResponse,
  WaitlistListResponse,
} from '~~/shared/contracts/admin'
import type {
  AppealItem,
  BanBody,
  CreateAppealBody,
  DecisionBody,
  LiftBody,
  QueueItem,
  QueueResponse,
  RemoveLinkBody,
  SanctionBody,
  UndoBody,
} from '~~/shared/contracts/moderation'
import type { ReportBody } from '~~/shared/contracts/reports'
import type { AdminBugReportsResponse, BugReportResponse, BugReportStatusResponse } from '~~/shared/contracts/feedback'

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
export async function call<T>(path: string, options: Options = {}, fetch: typeof $fetch = $fetch): Promise<T> {
  try {
    // Idempotent requests are retried once by $fetch; not on 409 (conflict) nor 429 (wait for Retry-After)
    const body: unknown = await fetch(path, { retryStatusCodes: [408, 500, 502, 503, 504], ...options })
    return body as T
  } catch (error) {
    const status = (error as FetchError).statusCode ?? 0
    // The common error format (03 § API); anything else (network, proxy page) is INTERNAL
    const body = ((error as FetchError).data as Partial<ErrorResponse> | undefined)?.error
    throw typeof body?.code === 'string'
      ? new ApiError(body.code, status, body.correlationId, body.details as ApiError['details'])
      : new ApiError('INTERNAL', status)
  }
}

/** i18n key of the message to show for any error thrown by the client (`errors.<CODE>`). */
export const errorMessageKey = (error: unknown) => `errors.${error instanceof ApiError ? error.code : 'INTERNAL'}`

export const api = {
  health: () => call<HealthResponse>('/api/health'),
  publicSettings: (fetch?: typeof $fetch) => call<PublicSettings>('/api/settings/public', {}, fetch),
  // 204 without body (US-01.2, US-56.4: the same answer whatever the email)
  signup: (body: SignupBody) => call<unknown>('/api/auth/signup', { method: 'POST', body }),
  waitlist: (body: WaitlistBody) => call<unknown>('/api/waitlist', { method: 'POST', body }),
  // 204, the session cookie is set (US-03.1)
  signin: (body: SigninBody) => call<unknown>('/api/auth/signin', { method: 'POST', body }),
  signout: () => call<unknown>('/api/auth/signout', { method: 'POST' }),
  me: (fetch?: typeof $fetch) => call<MeResponse>('/api/me', {}, fetch),
  // 204: email verified and session opened (US-01.4, Q44)
  verifyEmail: (body: VerifyEmailBody) => call<unknown>('/api/auth/verify-email', { method: 'POST', body }),
  resendVerification: (body: ResendVerificationBody) =>
    call<unknown>('/api/auth/resend-verification', { method: 'POST', body }),
  // 204 whatever the email (US-04.1, US-04.4)
  forgotPassword: (body: ForgotPasswordBody) => call<unknown>('/api/auth/password/forgot', { method: 'POST', body }),
  // 204: password changed, every session ended, a new one opened (US-04.3)
  resetPassword: (body: ResetPasswordBody) => call<unknown>('/api/auth/password/reset', { method: 'POST', body }),
  // US-07.3: 400 VALIDATION_FAILED field currentPassword (wrong, none) or password, 429 after 5 wrong old passwords
  changePassword: (body: ChangePasswordBody) => call<unknown>('/api/me/password', { method: 'POST', body }),
  // US-82: identifiers as stored; PUT replaces the list, 400 VALIDATION_FAILED field = the network, 429 after 20 / h
  socialLinks: () => call<SocialLinksBody>('/api/me/social-links'),
  // US-07.2: email of the account; the change sends a link (204 even for another account's address), 429 after 3 / h
  account: () => call<AccountResponse>('/api/me/account'),
  changeEmail: (body: EmailChangeBody) => call<unknown>('/api/me/email', { method: 'POST', body }),
  // US-07.4: 403 FORBIDDEN reason last_sign_in_method, 404 when not linked
  unlinkOAuth: (provider: 'google' | 'battlenet') => call<unknown>(`/api/me/oauth/${provider}`, { method: 'DELETE' }),
  confirmEmail: (body: VerifyEmailBody) => call<unknown>('/api/auth/email/confirm', { method: 'POST', body }),
  // Account deletion (US-09.1, US-09.4)
  deleteAccount: () => call<unknown>('/api/me/deletion', { method: 'POST' }),
  cancelDeletion: (body: VerifyEmailBody) => call<unknown>('/api/auth/deletion/cancel', { method: 'POST', body }),
  setSocialLinks: (body: SocialLinksBody) => call<unknown>('/api/me/social-links', { method: 'PUT', body }),
  // public profile (US-05.3); 404 NOT_FOUND for an unknown, banned or deleted account
  profile: (username: string, fetch?: typeof $fetch) =>
    call<ProfileResponse>(`/api/users/${encodeURIComponent(username)}`, {}, fetch),
  // US-05.1, US-05.4: 409 CONFLICT when taken, 429 RATE_LIMITED within 30 days of the last change
  updateMe: (body: MeUpdateBody) => call<MeResponse>('/api/me', { method: 'PATCH', body }),
  // US-05.2: why a username cannot be used
  usernameAvailability: (name: string) =>
    call<UsernameAvailabilityResponse>(`/api/usernames/${encodeURIComponent(name)}/availability`),
  sessions: () => call<SessionsResponse>('/api/me/sessions'),
  // 204 (US-03.8, US-03.9)
  revokeSession: (id: string) => call<unknown>(`/api/me/sessions/${id}`, { method: 'DELETE' }),
  revokeOtherSessions: () => call<unknown>('/api/me/sessions/revoke-others', { method: 'POST' }),
  // identity back from the provider, waiting for its account or its link (US-02.1, US-02.3); 404 once gone
  oauthPending: () => call<OAuthPendingResponse>('/api/auth/oauth/pending'),
  // 204: account created and session opened (US-02.1)
  completeOAuth: (body: OAuthCompleteBody) => call<unknown>('/api/auth/oauth/complete', { method: 'POST', body }),
  // Quest log and bell (US-35.1, US-35.3); 404 for another member's notification
  notifications: () => call<NotificationsResponse>('/api/notifications'),
  unreadCount: () => call<UnreadCountResponse>('/api/notifications/unread-count'),
  markNotificationRead: (id: string) => call<unknown>(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => call<unknown>('/api/notifications/read-all', { method: 'POST' }),
  // « My captures » (US-14.4): every status, 30 per page
  myPhotos: (cursor?: string) => call<MyPhotosResponse>('/api/me/photos', { query: cursor ? { cursor } : {} }),
  // Grids (US-20.1): published captures by pages of 30; 404 NOT_FOUND for an unknown or archived version
  photos: (query: Partial<PhotosQuery>, fetch?: typeof $fetch) => call<PhotosResponse>('/api/photos', { query }, fetch),
  // Photo page (US-25.1): 404 NOT_FOUND for a capture that is not published
  photo: (id: string, fetch?: typeof $fetch) => call<PhotoResponse>(`/api/photos/${id}`, {}, fetch),
  // Previous / next and the « More from » block of a photo page (US-67.2, US-70.1, US-70.2)
  related: (id: string, fetch?: typeof $fetch) => call<RelatedResponse>(`/api/photos/${id}/related`, {}, fetch),
  // Search (US-21): a page of captures, the corrected query (a typo) or what to offer when nothing is found
  search: (query: Partial<SearchQuery>, fetch?: typeof $fetch) => call<SearchResponse>('/api/search', { query }, fetch),
  // The captures of a profile (US-05.3): public ones, newest first, by pages of 30
  userPhotos: (username: string, cursor?: string, fetch?: typeof $fetch) =>
    call<PhotosResponse>(
      `/api/users/${encodeURIComponent(username)}/photos`,
      { query: cursor ? { cursor } : {} },
      fetch,
    ),
  // Captures liked by the signed-in member (Q122, T-57ao): own profile "Liked" tab
  myLikes: (cursor?: string, fetch?: typeof $fetch) =>
    call<PhotosResponse>('/api/me/likes', { query: cursor ? { cursor } : {} }, fetch),
  // Data export (US-06, v1.x, T-65): 1 export per 7 days
  requestDataExport: () => call<{ id: string; expiresAt: string }>('/api/me/export', { method: 'POST' }),
  // Donations (US-76, US-77, US-78, v1.1, T-68, T-69)
  createDonation: (body: CreateDonationBody) =>
    call<DonationCheckoutResponse>('/api/donations/checkout', { method: 'POST', body }),
  donationStatus: (ref: string, fetch?: typeof $fetch) =>
    call<DonationStatusResponse>('/api/donations/status', { query: { ref } }, fetch),
  myDonations: (fetch?: typeof $fetch) => call<MyDonationsResponse>('/api/me/donations', {}, fetch),
  // Legal / Terms versions (US-74.2, US-74.3, v1.x, T-70)
  legalStatus: (fetch?: typeof $fetch) =>
    call<{
      currentVersion: string
      upcoming: { version: string; summaryEn: string; summaryFr: string; effectiveAt: string } | null
    }>('/api/legal/status', {}, fetch),
  acceptTerms: () => call<{ version: string }>('/api/me/terms/accept', { method: 'POST' }),
  // Appeals (US-52.4, US-52.5, v1.x, T-71)
  submitAppeal: (body: CreateAppealBody) => call<AppealItem>('/api/appeals', { method: 'POST', body }),
  // Easter eggs (US-80.2, v1.x, T-72)
  claimNinjaLooter: () => call<{ badge: 'ninja_looter' }>('/api/me/badges/ninja-looter', { method: 'POST' }),
  // Secret quests player (US-81.1, US-81.4, v1.x, T-73)
  attemptSecret: (slug: string, body: SecretAttemptBody) =>
    call<SecretAttemptResponse>(`/api/secrets/${encodeURIComponent(slug)}/attempt`, { method: 'POST', body }),
  activeSecret: (fetch?: typeof $fetch) => call<ActiveSecretQuestResponse>('/api/secrets/active', {}, fetch),
  secretLandmark: (fetch?: typeof $fetch) => call<SecretLandmarkResponse>('/api/secrets/landmark', {}, fetch),
  secretHall: (slug: string, fetch?: typeof $fetch) =>
    call<HallOfSeekersResponse>(`/api/secrets/${encodeURIComponent(slug)}/hall`, {}, fetch),
  withdrawSecretHall: (slug: string) =>
    call<{ ok: boolean }>(`/api/secrets/${encodeURIComponent(slug)}/hall`, { method: 'DELETE' }),
  // Achievements (Hauts faits)
  achievements: (fetch?: typeof $fetch) => call<AchievementsResponse>('/api/achievements', {}, fetch),
  userAchievements: (username: string, fetch?: typeof $fetch) =>
    call<AchievementsResponse>(`/api/users/${encodeURIComponent(username)}/achievements`, {}, fetch),
  // Secret quests admin (US-81.6, v1.x, T-74)
  adminSecrets: (fetch?: typeof $fetch) => call<{ items: AdminSecretQuestView[] }>('/api/admin/secrets', {}, fetch),
  createSecretQuest: (body: CreateSecretQuestBody) =>
    call<AdminSecretQuestView>('/api/admin/secrets', { method: 'POST', body }),
  addSecretStep: (id: string, body: AddSecretStepBody) =>
    call<{ ok: boolean }>(`/api/admin/secrets/${id}/steps`, { method: 'POST', body }),
  setSecretQuestStatus: (id: string, body: SetSecretQuestStatusBody) =>
    call<AdminSecretQuestView>(`/api/admin/secrets/${id}/status`, { method: 'POST', body }),
  setSecretQuestTexts: (id: string, body: SetSecretQuestTextsBody) =>
    call<AdminSecretQuestView>(`/api/admin/secrets/${id}/texts`, { method: 'POST', body }),
  // Follows and following feed (US-33, v1.x, T-60)
  followState: (username: string, fetch?: typeof $fetch) =>
    call<FollowStateResponse>(`/api/users/${encodeURIComponent(username)}/follow`, {}, fetch),
  followUser: (username: string) =>
    call<FollowStateResponse>(`/api/users/${encodeURIComponent(username)}/follow`, { method: 'PUT' }),
  unfollowUser: (username: string) =>
    call<FollowStateResponse>(`/api/users/${encodeURIComponent(username)}/follow`, { method: 'DELETE' }),
  followingFeed: (cursor?: string, fetch?: typeof $fetch) =>
    call<FollowingFeedResponse>('/api/feed', { query: cursor ? { cursor } : {} }, fetch),
  // Collections (US-34, v1.x, T-61)
  myCollections: (fetch?: typeof $fetch) => call<CollectionsResponse>('/api/collections', {}, fetch),
  userCollections: (username: string, fetch?: typeof $fetch) =>
    call<CollectionsResponse>(`/api/users/${encodeURIComponent(username)}/collections`, {}, fetch),
  createCollection: (body: CreateCollectionBody) =>
    call<CollectionSummary>('/api/collections', { method: 'POST', body }),
  collection: (id: string, cursor?: string, fetch?: typeof $fetch) =>
    call<CollectionDetailResponse>(`/api/collections/${id}`, { query: cursor ? { cursor } : {} }, fetch),
  updateCollection: (id: string, body: UpdateCollectionBody) =>
    call<{ id: string; name: string; description: string | null; isPublic: boolean }>(`/api/collections/${id}`, {
      method: 'PATCH',
      body,
    }),
  deleteCollection: (id: string) => call<unknown>(`/api/collections/${id}`, { method: 'DELETE' }),
  addToCollection: (id: string, body: AddCollectionPhotoBody) =>
    call<unknown>(`/api/collections/${id}/photos`, { method: 'POST', body }),
  removeFromCollection: (id: string, photoId: string) =>
    call<unknown>(`/api/collections/${id}/photos/${photoId}`, { method: 'DELETE' }),
  // Comments (US-31): newest first by pages; 400 text out of the rules or Turnstile asked, 403, 429
  comments: (photoId: string, cursor?: string, fetch?: typeof $fetch) =>
    call<CommentsResponse>(`/api/photos/${photoId}/comments`, { query: cursor ? { cursor } : {} }, fetch),
  postComment: (photoId: string, body: CommentBody) =>
    call<CommentItem>(`/api/photos/${photoId}/comments`, { method: 'POST', body }),
  editComment: (id: string, body: string) =>
    call<CommentEdited>(`/api/comments/${id}`, { method: 'PATCH', body: { body } }),
  deleteComment: (id: string) => call<unknown>(`/api/comments/${id}`, { method: 'DELETE' }),
  // Like of a comment (T-57x): 403 own comment, 429 past 120 likes in an hour
  likeComment: (id: string, like: boolean) =>
    call<LikeResponse>(`/api/comments/${id}/like`, { method: like ? 'PUT' : 'DELETE' }),
  // Likes (US-30): the member's state (never cached), like and unlike; 403 own capture, 429 past 120 in an hour
  likeState: (photoId: string) => call<LikeResponse>(`/api/photos/${photoId}/like`),
  like: (photoId: string) => call<LikeResponse>(`/api/photos/${photoId}/like`, { method: 'PUT' }),
  unlike: (photoId: string) => call<LikeResponse>(`/api/photos/${photoId}/like`, { method: 'DELETE' }),
  // HD download (US-23): a URL of the original for 5 min; 401 for a visitor, 429 past 100 in an hour
  download: (photoId: string) => call<DownloadResponse>(`/api/photos/${photoId}/download`, { method: 'POST' }),
  // The home (US-24, US-70.4): hero, capture of the week, latest captures
  home: (fetch?: typeof $fetch) => call<HomeResponse>('/api/home', {}, fetch),
  // Leaderboard (US-22, US-70.3, v1.x, T-63)
  leaderboard: (query: LeaderboardQuery, fetch?: typeof $fetch) =>
    call<LeaderboardResponse>('/api/leaderboard', { query }, fetch),
  // Contests (US-40, US-46, v1.x, T-64a)
  contests: (fetch?: typeof $fetch) => call<ContestsListResponse>('/api/contests', {}, fetch),
  contest: (slug: string, fetch?: typeof $fetch) =>
    call<ContestSummary>(`/api/contests/${encodeURIComponent(slug)}`, {}, fetch),
  contestWinner: (photoId: string, fetch?: typeof $fetch) =>
    call<ContestWinnerForPhotoResponse>('/api/contests/winner', { query: { photoId } }, fetch),
  adminContests: (fetch?: typeof $fetch) => call<ContestsListResponse>('/api/admin/contests', {}, fetch),
  createContest: (body: CreateContestBody) => call<ContestSummary>('/api/admin/contests', { method: 'POST', body }),
  publishContest: (id: string) => call<ContestSummary>(`/api/admin/contests/${id}/publish`, { method: 'POST' }),
  updateContest: (id: string, body: UpdateContestBody) =>
    call<ContestSummary>(`/api/admin/contests/${id}`, { method: 'PATCH', body }),
  cancelContest: (id: string, body: CancelContestBody) =>
    call<ContestSummary>(`/api/admin/contests/${id}/cancel`, { method: 'POST', body }),
  contestEligibility: (slug: string, fetch?: typeof $fetch) =>
    call<ContestEligibilityResponse>(`/api/contests/${encodeURIComponent(slug)}/eligibility`, {}, fetch),
  contestEntries: (slug: string, fetch?: typeof $fetch) =>
    call<ContestEntriesResponse>(`/api/contests/${encodeURIComponent(slug)}/entries`, {}, fetch),
  submitContestEntry: (slug: string, body: SubmitContestEntryBody) =>
    call<unknown>(`/api/contests/${encodeURIComponent(slug)}/entries`, { method: 'POST', body }),
  withdrawContestEntry: (slug: string) =>
    call<unknown>(`/api/contests/${encodeURIComponent(slug)}/entries`, { method: 'DELETE' }),
  // Upload form (US-10, US-11): catalogue reads, then the presigned URL and the completion (03 § Pipeline image)
  gameVersions: (fetch?: typeof $fetch) => call<GameVersionsResponse>('/api/game-versions', {}, fetch),
  suggestTags: (q: string) => call<TagSuggestResponse>('/api/tags/suggest', { query: { q } }),
  suggestZones: (q: string) => call<ZoneSuggestResponse>('/api/zones/suggest', { query: { q } }),
  zones: () => call<ZonesResponse>('/api/zones'),
  uploadUrl: (body: UploadUrlBody) => call<UploadUrlResponse>('/api/photos/upload-url', { method: 'POST', body }),
  // Idempotent on the server: a retry after a lost answer completes once
  completeUpload: (photoId: string, body: CompleteUploadBody) =>
    call<CompleteUploadResponse>(`/api/photos/${photoId}/complete`, {
      method: 'POST',
      body,
      headers: { 'idempotency-key': photoId },
    }),
  // Edit and deletion of one's own capture (US-12.1, US-12.2)
  myPhoto: (id: string) => call<MyPhotoResponse>(`/api/me/photos/${id}`),
  updatePhoto: (id: string, body: UpdatePhotoBody) => call<unknown>(`/api/photos/${id}`, { method: 'PATCH', body }),
  setQuestHighlight: (photoId: string, body: SetQuestHighlightBody) =>
    call<{ ok: true }>(`/api/admin/photos/${photoId}/quest-highlight`, { method: 'POST', body }),
  deletePhoto: (id: string) => call<unknown>(`/api/photos/${id}`, { method: 'DELETE' }),
  // New avatar (US-07.6): a square file of 2 MB at most, put, then 204 once sent to moderation; 429 after 10 a day
  avatarUploadUrl: (body: UploadUrlBody) =>
    call<AvatarUploadUrlResponse>('/api/me/avatar-upload-url', { method: 'POST', body }),
  completeAvatar: (version: string) => call<unknown>('/api/me/avatar/complete', { method: 'POST', body: { version } }),
  // MFA setup (US-55.2): POST to get secret + QR URI, then POST the first code to get 10 recovery codes shown once
  mfaSetup: () => call<MfaSetupResponse>('/api/auth/mfa/setup', { method: 'POST', body: {} }),
  mfaVerify: (body: MfaCodeBody) => call<MfaVerifyResponse>('/api/auth/mfa/verify', { method: 'POST', body }),
  // MFA challenge (US-55.2, US-55.5): 204 on success, session becomes verified
  mfaChallenge: (body: MfaCodeBody) => call<unknown>('/api/auth/mfa/challenge', { method: 'POST', body }),
  // Reauthentication before a sensitive action (US-55.4): 204, valid 5 min
  reauth: (body: ReauthBody) => call<unknown>('/api/auth/reauth', { method: 'POST', body }),
  // Administration (US-55): account search, role (US-55.1), TOTP reset of a staff member (US-55.5)
  adminUsers: (q: string) => call<AdminUsersResponse>('/api/admin/users', { query: { q } }),
  adminSetRole: (id: string, role: AdminUser['role']) =>
    call<AdminUser>(`/api/admin/users/${id}/role`, { method: 'PATCH', body: { role } }),
  adminResetMfa: (id: string) => call<unknown>(`/api/admin/users/${id}/mfa-reset`, { method: 'POST' }),
  // Admin settings and audit log (US-56, US-58.2)
  adminSettings: (fetch?: typeof $fetch) => call<AdminSettingsResponse>('/api/admin/settings', {}, fetch),
  adminUpdateSetting: (body: UpdateSettingBody) => call<unknown>('/api/admin/settings', { method: 'PATCH', body }),
  adminAudit: (query: Partial<AuditQuery> = {}, fetch?: typeof $fetch) =>
    call<AuditResponse>('/api/admin/audit', { query }, fetch),
  // Admin invites & waitlist (US-56.4, US-56.5)
  adminInvite: (body: AdminInviteBody) => call<AdminInviteResponse>('/api/admin/invites', { method: 'POST', body }),
  adminWaitlist: (fetch?: typeof $fetch) => call<WaitlistListResponse>('/api/admin/waitlist', {}, fetch),
  adminPromoteWaitlist: (id: string) =>
    call<AdminInviteResponse>(`/api/admin/waitlist/${id}/promote`, { method: 'POST' }),
  // Moderation (US-52.1, US-52.2): the queue, then a reasoned decision (204)
  moderationQueue: () => call<QueueResponse>('/api/admin/moderation/queue'),
  moderationDecide: (body: DecisionBody) => call<unknown>('/api/admin/moderation/decisions', { method: 'POST', body }),
  // Email appeal (US-52.6): a capture by its identifier, then the undo of its removal (204)
  moderationCapture: (id: string) => call<QueueItem>(`/api/admin/moderation/photos/${id}`),
  moderationUndo: (body: UndoBody) => call<unknown>('/api/admin/moderation/undo', { method: 'POST', body }),
  // An abusive social link removed (US-82.6): 204
  moderationRemoveLink: (body: RemoveLinkBody) =>
    call<unknown>('/api/admin/moderation/remove-link', { method: 'POST', body }),
  // Sanctions (US-53.1): a warning or a suspension, a suspension lifted (204)
  moderationSanction: (body: SanctionBody) =>
    call<unknown>('/api/admin/moderation/sanctions', { method: 'POST', body }),
  moderationLift: (body: LiftBody) => call<unknown>('/api/admin/moderation/sanctions/lift', { method: 'POST', body }),
  // A ban and its lift (US-53.3, US-53.4): an admin after a reauthentication (204)
  moderationBan: (body: BanBody) => call<unknown>('/api/admin/moderation/ban', { method: 'POST', body }),
  moderationLiftBan: (body: LiftBody) => call<unknown>('/api/admin/moderation/ban/lift', { method: 'POST', body }),
  // Report of a capture, comment or profile (US-51.1): 204, also when already reported
  report: (body: ReportBody) => call<unknown>('/api/reports', { method: 'POST', body }),
  // Catalogue of the administration (US-54, US-57.1): game versions and the zones typed freely
  adminGameVersions: (fetch?: typeof $fetch) => call<AdminGameVersionsResponse>('/api/admin/game-versions', {}, fetch),
  adminCreateGameVersion: (body: CreateGameVersionBody) =>
    call<unknown>('/api/admin/game-versions', { method: 'POST', body }),
  adminUpdateGameVersion: (slug: string, body: UpdateGameVersionBody) =>
    call<unknown>(`/api/admin/game-versions/${encodeURIComponent(slug)}`, { method: 'PATCH', body }),
  adminDeleteGameVersion: (slug: string) =>
    call<unknown>(`/api/admin/game-versions/${encodeURIComponent(slug)}`, { method: 'DELETE' }),
  adminCustomZones: (fetch?: typeof $fetch) => call<CustomZonesResponse>('/api/admin/zones/review', {}, fetch),
  adminMergeZone: (body: MergeZoneBody) => call<unknown>('/api/admin/zones/merge', { method: 'POST', body }),
  adminCreateZone: (body: CreateZoneBody) => call<unknown>('/api/admin/zones', { method: 'POST', body }),
  // Bug reports (US-60)
  bugReportStatus: () => call<BugReportStatusResponse>('/api/bug-reports/status'),
  submitBugReport: (body: FormData) => call<BugReportResponse>('/api/bug-reports', { method: 'POST', body }),
  adminBugReports: (fetch?: typeof $fetch) => call<AdminBugReportsResponse>('/api/admin/bug-reports', {}, fetch),
  adminMarkBugReportSpam: (id: string) => call<unknown>(`/api/admin/bug-reports/${id}/spam`, { method: 'POST' }),
}
