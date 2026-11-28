// Minimalist pure-TS QR code encoder (Byte mode, EC Level L, versions 1–10) for TOTP URIs.
// Zero external dependencies and 100% CSP-safe (renders directly to <canvas>).

const EC_CODEWORDS_L = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18]
const TOTAL_CODEWORDS = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346]
const NUM_BLOCKS_L = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4]
const ALIGNMENT_POS: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
]

// GF(256) with primitive polynomial 0x11d
const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
for (let i = 0, v = 1; i < 255; i++) {
  EXP[i] = v
  EXP[i + 255] = v
  LOG[v] = i
  v = v & 0x80 ? (v << 1) ^ 0x11d : v << 1
}

const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!)

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const factor = EXP[i]!
    for (let j = 0; j < poly.length; j++) {
      next[j]! ^= poly[j]!
      next[j + 1]! ^= gfMul(poly[j]!, factor)
    }
    poly = next
  }
  return poly
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGenerator(ecCount)
  const buf = new Uint8Array(data.length + ecCount)
  buf.set(data)
  for (let i = 0; i < data.length; i++) {
    const lead = buf[i]!
    if (lead === 0) continue
    for (let j = 0; j < gen.length; j++) buf[i + j]! ^= gfMul(gen[j]!, lead)
  }
  return buf.slice(data.length)
}

function chooseVersion(byteLen: number): number {
  for (let v = 1; v <= 10; v++) {
    const dataCap = TOTAL_CODEWORDS[v]! - EC_CODEWORDS_L[v]! * NUM_BLOCKS_L[v]!
    const headerBits = 4 + (v < 10 ? 8 : 16)
    if (headerBits + byteLen * 8 <= dataCap * 8) return v
  }
  throw new Error('QR payload too long')
}

function encodeCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const ecPerBlock = EC_CODEWORDS_L[version]!
  const blocks = NUM_BLOCKS_L[version]!
  const totalData = TOTAL_CODEWORDS[version]! - ecPerBlock * blocks
  const bits: number[] = []
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }
  push(0b0100, 4) // Byte mode
  push(bytes.length, version < 10 ? 8 : 16)
  for (const b of bytes) push(b, 8)
  const capBits = totalData * 8
  push(0, Math.min(4, capBits - bits.length))
  while (bits.length % 8 !== 0) bits.push(0)
  for (let pad = 0; bits.length < capBits; pad++) push(pad % 2 === 0 ? 0xec : 0x11, 8)

  const data = new Uint8Array(totalData)
  for (let i = 0; i < totalData; i++) {
    let byte = 0
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b]!
    data[i] = byte
  }

  const shortLen = Math.floor(totalData / blocks)
  const longCount = totalData % blocks
  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (let b = 0; b < blocks; b++) {
    const len = shortLen + (b >= blocks - longCount ? 1 : 0)
    const slice = data.slice(offset, offset + len)
    offset += len
    dataBlocks.push(slice)
    ecBlocks.push(rsRemainder(slice, ecPerBlock))
  }

  const out = new Uint8Array(TOTAL_CODEWORDS[version]!)
  let idx = 0
  for (let i = 0; i < shortLen + (longCount > 0 ? 1 : 0); i++) {
    for (const blk of dataBlocks) if (i < blk.length) out[idx++] = blk[i]!
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const blk of ecBlocks) out[idx++] = blk[i]!
  }
  return out
}

function formatBits(mask: number): number {
  const data = (0b01 << 3) | mask // EC level L = 01
  let rem = data << 10
  for (let i = 14; i >= 10; i--) if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10)
  return ((data << 10) | rem) ^ 0x5412
}

/** Builds a boolean QR matrix (`true` = dark module) for the given text. */
export function qrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text)
  const version = chooseVersion(bytes.length)
  const size = version * 4 + 17
  const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const reserved: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false))

  const set = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r]![c] = dark
      reserved[r]![c] = true
    }
  }

  const finder = (row: number, col: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const dark =
          inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4))
        set(row + dr, col + dc, dark)
      }
    }
  }
  finder(0, 0)
  finder(0, size - 7)
  finder(size - 7, 0)

  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }

  const pos = ALIGNMENT_POS[version]!
  for (const r of pos) {
    for (const c of pos) {
      if (reserved[r]![c]) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          set(r + dr, c + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0))
        }
      }
    }
  }

  // Reserve format info & dark module
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8]![i] = true
      reserved[i]![8] = true
    }
  }
  for (let i = 0; i < 8; i++) reserved[8]![size - 1 - i] = true
  for (let i = 0; i < 7; i++) reserved[size - 1 - i]![8] = true
  set(size - 8, 8, true)

  // Version info for v >= 7
  if (version >= 7) {
    let rem = version << 12
    for (let i = 17; i >= 12; i--) if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12)
    const vBits = (version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >>> i) & 1)
      const a = Math.floor(i / 3)
      const b = size - 11 + (i % 3)
      set(a, b, bit)
      set(b, a, bit)
    }
  }

  const codewords = encodeCodewords(bytes, version)
  const mask = 0
  let bitIdx = 0
  let up = true
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      const r = up ? size - 1 - vert : vert
      for (let lr = 0; lr < 2; lr++) {
        const c = right - lr
        if (reserved[r]![c]) continue
        const byteIdx = bitIdx >>> 3
        const bit = byteIdx < codewords.length ? Boolean((codewords[byteIdx]! >>> (7 - (bitIdx & 7))) & 1) : false
        bitIdx++
        const invert = (r + c) % 2 === 0 // mask 0
        grid[r]![c] = invert ? !bit : bit
      }
    }
    up = !up
  }

  const fmt = formatBits(mask)
  for (let i = 0; i < 15; i++) {
    const bit = Boolean((fmt >>> i) & 1)
    if (i < 6) grid[8]![i] = bit
    else if (i < 8) grid[8]![i + 1] = bit
    else grid[8]![size - 15 + i] = bit
    if (i < 8) grid[size - 1 - i]![8] = bit
    else if (i < 9) grid[7]![8] = bit
    else grid[14 - i]![8] = bit
  }

  return grid
}

/** Renders a QR code onto a canvas with a 4-module quiet zone. */
export function drawQr(canvas: HTMLCanvasElement, text: string, scale = 5) {
  const matrix = qrMatrix(text)
  const quiet = 4
  const total = (matrix.length + quiet * 2) * scale
  canvas.width = total
  canvas.height = total
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, total, total)
  ctx.fillStyle = '#000000'
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r]![c]) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale)
    }
  }
}
