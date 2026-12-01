import { encode } from 'uqr'

/** Renders the otpauth URI as a QR code on a canvas (US-55.2), black on white with a 4-module quiet zone. */
export function drawQr(canvas: HTMLCanvasElement, text: string, scale = 5) {
  const { data } = encode(text, { border: 4 })
  const total = data.length * scale
  canvas.width = total
  canvas.height = total
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, total, total)
  ctx.fillStyle = '#000000'
  data.forEach((row, r) => row.forEach((dark, c) => dark && ctx.fillRect(c * scale, r * scale, scale, scale)))
}
