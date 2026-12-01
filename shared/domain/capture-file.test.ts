import { describe, expect, it } from 'vitest'
import { MAX_CAPTURE_BYTES, SNIFF_BYTES, sniffType, validateCaptureFile } from './capture-file'

const file = { contentType: 'image/png', bytes: 5_000_000, width: 1920, height: 1080 }

describe('capture file rules', () => {
  it('US-10.1 accepts a JPEG, PNG or WebP up to 20 MB, 640 to 7680 px on the long side, up to 8K', () => {
    for (const contentType of ['image/jpeg', 'image/png', 'image/webp'])
      expect(validateCaptureFile({ ...file, contentType })).toEqual({ ok: true, value: contentType })
    expect(validateCaptureFile({ ...file, bytes: MAX_CAPTURE_BYTES }).ok).toBe(true)
    expect(validateCaptureFile({ ...file, width: 640, height: 360 }).ok).toBe(true)
    expect(validateCaptureFile({ ...file, width: 7680, height: 4320 }).ok).toBe(true)
    expect(validateCaptureFile({ ...file, width: 1080, height: 1920 }).ok).toBe(true) // portrait
  })

  it('US-10.2 refuses another type, an empty or too large file, and dimensions out of range, with the reason', () => {
    for (const contentType of ['image/gif', 'image/svg+xml', 'image/heic', 'image/x-tga'])
      expect(validateCaptureFile({ ...file, contentType })).toEqual({ ok: false, error: 'type' })
    expect(validateCaptureFile({ ...file, bytes: 0 })).toEqual({ ok: false, error: 'empty' })
    expect(validateCaptureFile({ ...file, bytes: MAX_CAPTURE_BYTES + 1 })).toEqual({ ok: false, error: 'too_large' })
    for (const [width, height] of [
      [639, 400],
      [7681, 1000],
      [7680, 4321], // above 33.2 Mpx
      [1920, 0],
    ])
      expect(validateCaptureFile({ ...file, width: width!, height: height! })).toEqual({
        ok: false,
        error: 'dimensions',
      })
  })
})

describe('sniffType', () => {
  it('US-10.3 detects JPEG, PNG and WebP from magic bytes and refuses SVG/HTML/empty', () => {
    expect(SNIFF_BYTES).toBe(12)
    expect(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg')
    expect(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png')
    expect(sniffType(new TextEncoder().encode('RIFF1234WEBP'))).toBe('image/webp')
    expect(sniffType(new TextEncoder().encode('<svg></svg>'))).toBeNull()
    expect(sniffType(new TextEncoder().encode('<html></html>'))).toBeNull()
    expect(sniffType(new Uint8Array())).toBeNull()
  })
})
