import type { Fingerprint } from '../application/ports'

/** HMAC-SHA-256 of a value with the server key (IP_HASH_KEY): stored instead of an email or an OAuth subject. */
export function hmacFingerprint(key: string): Fingerprint {
  const imported = crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return async (value) => {
    const signature = await crypto.subtle.sign('HMAC', await imported, new TextEncoder().encode(value))
    return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
}
