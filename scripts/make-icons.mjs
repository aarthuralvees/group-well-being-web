// Generates the extension icons (a green ring on a rounded square) as PNGs, no dependencies.
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../extension/public/icons')

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const s = size / 128
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / s
      const py = (y + 0.5) / s
      // rounded square background
      const r = 28
      const dx = Math.max(Math.abs(px - 64) - (64 - r), 0)
      const dy = Math.max(Math.abs(py - 64) - (64 - r), 0)
      const inBg = Math.hypot(dx, dy) <= r
      // ring
      const d = Math.hypot(px - 64, py - 64)
      const inRing = d >= 24 && d <= 40
      // small dot in the middle
      const inDot = d <= 10
      let rgba = [0, 0, 0, 0]
      if (inBg) rgba = [16, 185, 129, 255]
      if (inBg && (inRing || inDot)) rgba = [255, 255, 255, 255]
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw.set(rgba, o)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), png(size))
}
console.log('Icons written to', outDir)
