// identity module (03-architecture.md § Modules): accounts, passwords, emails.
export type {
  Actor,
  AuditEntry,
  Fingerprint,
  BetaInvite,
  BreachChecker,
  EmailMessage,
  EmailToken,
  HumanVerifier,
  IdentityRepository,
  Locale,
  Mailer,
  MfaState,
  NewSession,
  SessionSummary,
  NewUser,
  OAuthProvider,
  OAuthProviderName,
  PasswordHasher,
  SecretBox,
  SocialLink,
  UserSummary,
} from './application/ports'
export { signup, SIGNUP_PER_IP, TERMS_VERSION } from './application/signup'
export { verifyEmail } from './application/verify-email'
export { signin } from './application/signin'
export { completeOAuthSignup, oauthCallback, startOAuth, type PendingOAuth } from './application/oauth'
export { battlenetOAuthProvider, fakeOAuthProvider, googleOAuthProvider } from './infrastructure/oauth-providers'
export { listSessions, resolveSession, revokeOtherSessions, revokeSession, signout } from './application/sessions'
export { downloadDataExport, requestDataExport, type DataExportBundle } from './application/data-export'
export { drizzleDataExportRepository } from './infrastructure/drizzle-data-export-repository'
export { acceptCurrentTerms, getLegalStatus, publishLegalVersion } from './application/legal-versions'
export { drizzleLegalVersionsRepository } from './infrastructure/drizzle-legal-versions-repository'
export { claimKonami, claimNinjaLooter } from './application/badges'
export { drizzleBadgesRepository } from './infrastructure/drizzle-badges-repository'
export type { DeviceSession } from './application/sessions'
export { joinWaitlist } from './application/join-waitlist'
export { resendVerification } from './application/resend-verification'
export { forgotPassword } from './application/forgot-password'
export { resetPassword } from './application/reset-password'
export { changePassword } from './application/change-password'
export { challengeMfa, mfaStatus, startMfaSetup, verifyMfa, type MfaStatus } from './application/mfa'
export { reauth } from './application/reauth'
export { listAuditLog, type AuditLogRecord, type AuditReader } from './application/audit'
export { drizzleAuditReader } from './infrastructure/drizzle-audit-reader'
export {
  listWaitlist,
  promoteWaitlistEntry,
  sendBetaInvite,
  type AdminInvitesRepository,
  type WaitlistRow,
} from './application/admin-invites'
export { drizzleAdminInvitesRepository } from './infrastructure/drizzle-admin-invites'
export { resetUserMfa, searchUsers, setUserRole } from './application/roles'
export { aesGcmSecretBox } from './infrastructure/aes-gcm-secret-box'
export { hmacFingerprint } from './infrastructure/hmac-fingerprint'
export { emailIdentity, oauthIdentity } from './application/ports'
export { getSocialLinks, setSocialLinks } from './application/social-links'
export { confirmEmailChange, getAccount, requestEmailChange } from './application/email-change'
export { cancelAccountDeletion, requestAccountDeletion } from './application/account-deletion'
export {
  purgeAccount,
  PURGES_PER_DAY,
  queueAccountPurges,
  type AccountMedia,
  type AccountPurgeRepository,
} from './application/account-purge'
export { drizzleAccountPurge } from './infrastructure/drizzle-account-purge'
export { accountPurgeConsumer } from './interface/account-purge-consumer'
export { unlinkOAuth } from './application/linked-accounts'
export { getProfile, updateProfile } from './application/profiles'
export { changeUsername, usernameAvailability } from './application/usernames'
export {
  notSanctioned,
  REAUTH_WINDOW_MS,
  requireOwner,
  requireReauth,
  requireRole,
  requireStaff,
  requireVerified,
  type PolicyDenial,
} from './domain/policies'
export { argon2idHasher } from './infrastructure/argon2id-hasher'
export {
  drizzleIdentityRepository,
  purgeEndedInvites,
  purgeExpiredBans,
  purgeExpiredRedirects,
  purgeOldAudit,
  purgeWaitlist,
  liftEndedSuspensions,
  purgeExpiredTokens,
} from './infrastructure/drizzle-identity-repository'
export { hibpBreachChecker } from './infrastructure/hibp-breach-checker'
export { fakeMailer, resendMailer } from './infrastructure/resend-mailer'
export { mailboxKey, mailboxMailer } from './infrastructure/mailbox-mailer'
export { fakeHumanVerifier, turnstileVerifier, TURNSTILE_DUMMY_TOKEN } from './infrastructure/turnstile-verifier'
export { emailsConsumer } from './interface/emails-consumer'
export { orThrow } from './interface/identity-http'
