import type { Faction } from '../../../../shared/domain/faction'
import type { NotificationPrefs } from '../../../../shared/domain/notification-prefs'
import type { SocialPlatform } from '../../../../shared/domain/social-links'

/** A stored social network identifier (US-82); the website is its https URL. */
export interface SocialLink {
  platform: SocialPlatform
  handle: string
}

/** Port: password hashing (ADR-015). `needsRehash`: stored with older parameters, rehash at sign-in. */
export interface PasswordHasher {
  hash(password: string): Promise<string>
  verify(password: string, stored: string): Promise<{ valid: boolean; needsRehash: boolean }>
}

/** Port: is the password in a known breach (HIBP, k-anonymity; 08-securite.md § 3). */
export interface BreachChecker {
  isBreached(password: string): Promise<boolean>
}

export interface EmailMessage {
  to: string
  subject: string
  text: string
  /** HTML version (T-57s): label of the button made of the link, and language of the email. */
  button?: string
  locale?: Locale
}

/** Port: transactional emails (Resend). Rejects when the provider refuses the message. */
export interface Mailer {
  send(message: EmailMessage): Promise<void>
}

/**
 * Port: anti-bot check of a form (Turnstile siteverify). `false` for a missing, invalid or reused token, or one
 * solved for another form (`action`: the `data-action` of the widget).
 */
export interface HumanVerifier {
  verify(token: string, ip: string | undefined, action: string): Promise<boolean>
}

export type Locale = 'en' | 'fr'
export type EmailTokenType = 'verify' | 'reset' | 'email_change' | 'deletion_cancel'

export interface NewUser {
  id: string
  /** null: OAuth account whose provider gave no verified email */
  email: string | null
  username: string
  /** null: OAuth account (a password can be set by reset, Q52) */
  passwordHash: string | null
  /** Set for an email verified by the OAuth provider (US-02.1). */
  emailVerifiedAt?: Date
  locale: Locale
  termsAcceptedAt: Date
  termsVersion: string
  /** Consent to announcement emails, ticked at sign-up (T-57r); absent: none. */
  announcementsAcceptedAt?: Date
}

export type OAuthProviderName = 'google' | 'battlenet'

/** Identity given by an OAuth provider; `email` only when the provider verified it (08-securite.md § 3). */
export interface OAuthIdentity {
  subject: string
  email: string | null
}

/** Port: OAuth provider, authorization code flow with PKCE S256 (08-securite.md § 3). */
export interface OAuthProvider {
  authorizationUrl(params: { state: string; codeChallenge: string; redirectUri: string }): string
  /** Exchanges the code; rejects when the provider refuses it or answers out of contract. */
  identity(params: { code: string; codeVerifier: string; redirectUri: string }): Promise<OAuthIdentity>
}

export interface EmailToken {
  id: string
  userId: string
  type: EmailTokenType
  tokenHash: string
  expiresAt: Date
  usedAt: Date | null
  /** Address to confirm (`email_change` only, US-07.2). */
  newEmail: string | null
}

/** Beta invitation (US-56.4): only the hash of its token and a keyed fingerprint of the email are stored. */
export interface BetaInvite {
  id: string
  emailHmac: string
  tokenHash: string
  invitedBy: string | null
  expiresAt: Date
}

/** Member behind a session (re-read at each request: a ban applies at once, 08-securite.md § 4). */
export interface Actor {
  id: string
  username: string
  role: 'user' | 'moderator' | 'admin'
  status: string
  emailVerified: boolean
  /** Staff: the session passed the TOTP (08-securite.md § 3). */
  mfaVerified: boolean
  /** Latest reauthentication of the session (08-securite.md § 3): sensitive actions require it within 5 min. */
  reauthAt?: Date | null
  /** Version of the avatar shown (US-07.6), null for the initial; set from the session only. */
  avatar?: string | null
}

/** Port: authenticated encryption of the TOTP secrets (AES-GCM, `MFA_ENCRYPTION_KEY`). */
export interface SecretBox {
  seal(plain: string): Promise<string>
  /** Rejects for a value sealed with another key or altered. */
  open(sealed: string): Promise<string>
}

/** TOTP of a staff account: `secretEnc` without `enabledAt` is a setup waiting for its first code. */
export interface MfaState {
  secretEnc: string | null
  enabledAt: Date | null
  /** Last accepted 30 s step: a code of this step or before is refused (replay). */
  lastStep: number | null
}

export interface NewSession {
  /** SHA-256 of the 256-bit id carried by the sealed cookie (ADR-010). */
  idHash: string
  userId: string
  lastSeenAt: Date
  expiresAt: Date
  userAgentSummary: string | null
  /** Set when the session is opened by the TOTP (a new id at this privilege change, 08-securite.md § 3). */
  mfaVerifiedAt?: Date
}

export interface SessionSummary {
  idHash: string
  createdAt: Date
  lastSeenAt: Date
  userAgentSummary: string | null
}

/** Port: a keyed fingerprint (HMAC) of an identity, kept instead of the identity itself (US-53.5). */
export type Fingerprint = (value: string) => Promise<string>

/** What a fingerprint is taken of: the lower-case email, or the provider and subject of an OAuth identity. */
export const emailIdentity = (email: string) => `email:${email.toLowerCase()}`
export const oauthIdentity = (provider: string, subject: string) => `oauth:${provider}:${subject}`

export type Role = Actor['role']

/** An account as the administration lists it (`/api/admin/users`). */
export interface UserSummary {
  id: string
  username: string
  role: Role
  status: string
}

/** Insert-only row of the audit_log (US-58.1); `before` / `after` hold the changed fields. */
export interface AuditEntry {
  actorId: string | null
  action: string
  targetType: string
  targetId: string
  before: unknown
  after: unknown
}

/** Port: accounts, email tokens, sessions, beta invitations and waiting list. Email and username comparisons ignore case. */
export interface IdentityRepository {
  findUserIdByEmail(email: string): Promise<string | null>
  usernameTaken(username: string): Promise<boolean>
  /** `email_taken` / `username_taken`: a concurrent sign-up won the unique index. */
  createUser(user: NewUser): Promise<'created' | 'email_taken' | 'username_taken'>
  /** `email` null: account without email (Battle.net, Q55). */
  findRecipient(userId: string): Promise<{
    email: string | null
    username: string
    locale: Locale
    notificationPrefs: NotificationPrefs
    faction: Faction | null
    announcements: boolean
  } | null>
  createEmailToken(token: Omit<EmailToken, 'usedAt' | 'newEmail'> & { newEmail?: string }): Promise<void>
  findEmailToken(tokenHash: string, type: EmailTokenType): Promise<EmailToken | null>
  /** Marks the token used; `false` if it already was (concurrent use). */
  useEmailToken(id: string, at: Date): Promise<boolean>
  /** Marks every unused token of this type of `userId` used (US-04.5: the other reset links after a reset). */
  useEmailTokens(userId: string, type: EmailTokenType, at: Date): Promise<void>
  markEmailVerified(userId: string, at: Date): Promise<void>
  /** New address of the account, verified at `verifiedAt` (US-07.2). */
  setEmail(userId: string, email: string, verifiedAt: Date): Promise<void>
  setPasswordHash(userId: string, passwordHash: string): Promise<void>
  findPasswordHash(userId: string): Promise<string | null>
  /** Active admins, alerted when a staff TOTP is blocked (08-securite.md § 8). */
  findAdminIds(): Promise<string[]>
  countAdmins(): Promise<number>
  /** Accounts whose username starts with `prefix`, ignoring case, at most `limit`, by username. */
  searchUsers(prefix: string, limit: number): Promise<UserSummary[]>
  findUserSummary(userId: string): Promise<UserSummary | null>
  setRole(userId: string, role: Role): Promise<void>
  /** Clears the TOTP and the recovery codes, revokes every session (US-55.5). */
  resetMfa(userId: string, at: Date): Promise<void>
  writeAudit(entry: AuditEntry): Promise<void>
  /** Whether one of these fingerprints belongs to a ban still running at `at` (US-53.5). */
  isBannedIdentity(fingerprints: string[], at: Date): Promise<boolean>
  findCredentials(email: string): Promise<{ userId: string; passwordHash: string | null; status: string } | null>
  /** Public fields of the account of `username`, ignoring case; `username` in its display case. */
  findProfile(username: string): Promise<{
    id: string
    avatar: string | null
    username: string
    bio: string | null
    createdAt: Date
    status: string
    socialLinks: SocialLink[] // in the order of SOCIAL_PLATFORMS
    /** The capture chosen as banner (T-57z), only while it is public; null: the default banner. */
    cover: string | null
  } | null>
  /**
   * Bio, language, notification preferences and faction of the account (US-07.1, US-07.5, T-57p); a field left out keeps its
   * value, the given preferences are merged into the stored ones.
   */
  updateProfile(
    userId: string,
    fields: {
      bio?: string | null
      locale?: Locale
      notificationPrefs?: Partial<NotificationPrefs>
      faction?: Faction
      /** T-57r: consent given now (true) or withdrawn (false) */
      announcements?: { at: Date } | null
      /** T-57z: one of its public captures as the banner, null to remove it */
      coverPhotoId?: string | null
    },
  ): Promise<void>
  /** Whether `photoId` is a public capture of the account (T-57z: the only ones fit for a banner). */
  ownsPublicPhoto(userId: string, photoId: string): Promise<boolean>
  /** Replaces all the social links of the account (US-82). */
  setSocialLinks(userId: string, links: SocialLink[]): Promise<void>
  /** Current username of the account and date of its last change (US-05.4). */
  findUsername(userId: string): Promise<{ username: string; changedAt: Date | null } | null>
  /** Usernames of the accounts among `ids`, by id, without the banned ones or those being deleted (Q69). */
  usernames(ids: string[]): Promise<Map<string, string>>
  /** Avatar of the account (US-07.6): the version shown and the one waiting for its processing or moderation. */
  findAvatar(userId: string): Promise<{ current: string | null; pending: string | null } | null>
  /** A new avatar waits as `pending`, replacing any other pending one; the current one stays shown. */
  setPendingAvatar(userId: string, version: string): Promise<void>
  /** The pending `version` becomes the avatar shown; the version it replaces, or false if `version` was not pending. */
  promoteAvatar(userId: string, version: string): Promise<{ previous: string | null } | false>
  /** Forgets the pending `version` (rejected or failed); false if it was not pending. */
  dropPendingAvatar(userId: string, version: string): Promise<boolean>
  /** Account holding `username` ignoring case: as its current name, or as a former one redirected after `at`. */
  usernameOwner(username: string, at: Date): Promise<string | null>
  /** Renames; the previous name redirects to the account until `redirectUntil`, the new one stops redirecting. */
  renameUser(rename: {
    userId: string
    previous: string
    username: string
    at: Date
    redirectUntil: Date
  }): Promise<void>
  findOAuthAccount(provider: OAuthProviderName, subject: string): Promise<{ userId: string; status: string } | null>
  /** `false` (nothing written) when this identity is already linked. */
  linkOAuthAccount(link: { id: string; userId: string; provider: OAuthProviderName; subject: string }): Promise<boolean>
  /** Providers linked to the account (US-07.4), in a fixed order: google, battlenet. */
  listOAuthProviders(userId: string): Promise<OAuthProviderName[]>
  /** `false` (nothing deleted) when this provider is not linked to the account. */
  unlinkOAuthAccount(userId: string, provider: OAuthProviderName): Promise<boolean>
  createSession(session: NewSession): Promise<void>
  findSession(idHash: string): Promise<{
    createdAt: Date
    lastSeenAt: Date
    expiresAt: Date
    revokedAt: Date | null
    mfaVerifiedAt: Date | null
    reauthAt: Date | null
    account: Omit<Actor, 'mfaVerified' | 'reauthAt'>
  } | null>
  touchSession(idHash: string, lastSeenAt: Date, expiresAt: Date): Promise<void>
  markReauthenticated(idHash: string, at: Date): Promise<void>
  revokeSession(idHash: string, at: Date): Promise<void>
  /** Sessions of `userId` neither revoked nor expired at `at`, latest activity first (US-03.7). */
  listSessions(userId: string, at: Date): Promise<SessionSummary[]>
  /** Revokes an active session of `userId`; `false` when none matches (another member's, unknown or ended). */
  revokeUserSession(userId: string, idHash: string, at: Date): Promise<boolean>
  revokeOtherSessions(userId: string, keptIdHash: string, at: Date): Promise<void>
  /** `pending_deletion` since `at`, every session revoked (US-09.1). */
  requestDeletion(userId: string, at: Date): Promise<void>
  /** Active again if it was `pending_deletion`; `false` otherwise (US-09.4). */
  cancelDeletion(userId: string): Promise<boolean>
  findMfa(userId: string): Promise<MfaState | null>
  /** Stores a new secret waiting for its first code; does nothing once the TOTP is enabled. */
  setPendingMfa(userId: string, secretEnc: string): Promise<void>
  /** Enables the TOTP at its first code (`step`) and replaces the recovery codes by these hashes. */
  enableMfa(userId: string, enable: { at: Date; step: number; codeHashes: string[] }): Promise<void>
  /** Records `step` as the last accepted one; `false` if it is not after the stored one (replay, concurrent use). */
  useTotpStep(userId: string, step: number): Promise<boolean>
  /** Marks an unused recovery code of `userId` used; `false` when none matches. */
  useRecoveryCode(userId: string, codeHash: string, at: Date): Promise<boolean>
  createInvite(invite: BetaInvite): Promise<void>
  /** Id of the invitation of this token if it is unused and not expired at `at`. */
  findUsableInvite(tokenHash: string, at: Date): Promise<string | null>
  /** Marks the invitation used; `false` if it already was (concurrent use). */
  useInvite(id: string, at: Date): Promise<boolean>
  /** Does nothing for an email already on the list. */
  joinWaitlist(entry: { id: string; email: string; locale: Locale }): Promise<void>
}
