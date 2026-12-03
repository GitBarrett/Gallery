import { describe, expect, it } from 'vitest'
import { blockableInReadOnly } from './read-only'

describe('blockableInReadOnly', () => {
  it('US-56.3 features.readonly blocks the /api mutations: uploads, comments, likes, settings', () => {
    expect(blockableInReadOnly('POST', '/api/photos/upload-url')).toBe(true)
    expect(blockableInReadOnly('POST', '/api/photos/abc/comments')).toBe(true)
    expect(blockableInReadOnly('DELETE', '/api/photos/abc/like')).toBe(true)
    expect(blockableInReadOnly('PATCH', '/api/admin/settings?x=1')).toBe(true)
  })

  it('US-56.3 reads and pages stay open, and the session routes an admin needs to turn it off', () => {
    expect(blockableInReadOnly('GET', '/api/photos')).toBe(false)
    expect(blockableInReadOnly('HEAD', '/api/health')).toBe(false)
    expect(blockableInReadOnly('POST', '/signin')).toBe(false)
    expect(blockableInReadOnly('POST', '/api/auth/signin')).toBe(false)
    expect(blockableInReadOnly('POST', '/api/auth/mfa/challenge')).toBe(false)
    expect(blockableInReadOnly('POST', '/api/auth/signout')).toBe(false)
  })
})
