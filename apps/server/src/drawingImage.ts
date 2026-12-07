import { inflateSync } from 'node:zlib'
import { GAME_CONFIG } from '@draw-off/shared'

const PREFIX = 'data:image/png;base64,'
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

export function validDrawingImage(image: string | null): boolean {
  if (image === null) return true
  if (image.length > GAME_CONFIG.MAX_DRAWING_DATA_URL_LENGTH || !image.startsWith(PREFIX)) return false
  try {
    const encoded = image.slice(PREFIX.length)
    const bytes = Buffer.from(encoded, 'base64')
    if (bytes.toString('base64') !== encoded || !bytes.subarray(0, 8).equals(SIGNATURE)) return false
    let offset = 8
    let channels = 0
    let hasHeader = false
    let ended = false
    const data: Buffer[] = []
    while (offset + 12 <= bytes.length) {
      const length = bytes.readUInt32BE(offset)
      const end = offset + length + 12
      if (end > bytes.length) return false
      const kind = bytes.toString('ascii', offset + 4, offset + 8)
      const chunk = bytes.subarray(offset + 8, end - 4)
      if (crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) return false
      if (!hasHeader && kind !== 'IHDR') return false
      if (kind === 'IHDR') {
        if (hasHeader || length !== 13 || offset !== 8) return false
        if (chunk.readUInt32BE(0) !== GAME_CONFIG.DRAWING_WIDTH || chunk.readUInt32BE(4) !== GAME_CONFIG.DRAWING_HEIGHT) return false
        if (chunk[8] !== 8 || ![2, 6].includes(chunk[9]) || chunk[10] !== 0 || chunk[11] !== 0 || chunk[12] !== 0) return false
        channels = chunk[9] === 6 ? 4 : 3
        hasHeader = true
      } else if (kind === 'IDAT') {
        data.push(chunk)
      } else if (kind === 'IEND') {
        if (length !== 0 || end !== bytes.length) return false
        ended = true
        break
      } else if (!['sRGB', 'gAMA', 'cHRM', 'pHYs'].includes(kind)) {
        return false
      }
      offset = end
    }
    if (!ended || data.length === 0) return false
    const rowSize = GAME_CONFIG.DRAWING_WIDTH * channels + 1
    const expectedSize = rowSize * GAME_CONFIG.DRAWING_HEIGHT
    const pixels = inflateSync(Buffer.concat(data), { maxOutputLength: expectedSize })
    if (pixels.length !== expectedSize) return false
    for (let row = 0; row < GAME_CONFIG.DRAWING_HEIGHT; row++) {
      if (pixels[row * rowSize] > 4) return false
    }
    return true
  } catch {
    return false
  }
}
