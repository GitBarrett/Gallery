import { createHmac, timingSafeEqual } from 'node:crypto'

/** US-81.2: NFKC normalize, lowercase, collapse whitespace. */
export function normalizeSecretAnswer(raw: string): string {
  return raw.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
}

/** HMAC-SHA256 of normalized answer keyed by secretKey + questId. */
export function hashSecretAnswer(answer: string, questId: string, secretKey: string): string {
  const key = createHmac('sha256', secretKey).update(`secret-quest:${questId}`).digest()
  return createHmac('sha256', key).update(normalizeSecretAnswer(answer)).digest('hex')
}

export function verifySecretAnswer(
  provided: string,
  expectedHmac: string,
  questId: string,
  secretKey: string,
): boolean {
  const actual = hashSecretAnswer(provided, questId, secretKey)
  const a = Buffer.from(actual)
  const b = Buffer.from(expectedHmac)
  return a.length === b.length && timingSafeEqual(a, b)
}
