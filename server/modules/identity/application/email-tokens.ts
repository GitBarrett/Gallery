import type { Result } from '../../../../shared/domain/result'

/** Validity of a verification link (US-01.1). */
export const VERIFY_TTL_MS = 24 * 3600_000
/** Validity of a password reset link (US-04.1). */
export const RESET_TTL_MS = 3600_000
/** A deletion can be cancelled for 30 days, then the account is purged (US-09.2). */
export const DELETION_GRACE_MS = 30 * 24 * 3600_000

/** Error of an identity use case, mapped to HTTP by the interface layer. */
export type IdentityError =
  | { kind: 'invalid'; field: string; reason: string }
  | { kind: 'taken'; field: string }
  | { kind: 'conflict'; reason: string }
  | { kind: 'rate_limited'; retryAfterSeconds: number }
  | { kind: 'invite_required' }
  | { kind: 'forbidden'; reason: string }
  | { kind: 'not_found' }
  | { kind: 'invalid_credentials' }
  | { kind: 'oauth_failed' }
export type IdentityResult = Result<void, IdentityError>

export const invalid = (field: string, reason: string): IdentityError => ({ kind: 'invalid', field, reason })

/** Link token: 256 random bits, base64url (08-securite.md § 3). Only its hash is stored. */
export const newToken = (): string => base64url(crypto.getRandomValues(new Uint8Array(32)))

export function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

export async function hashToken(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}
