export const FILTERS = [
  ['original', 'Original'], ['auto', 'Auto'], ['magic', 'Magic Color'], ['natural', 'Natural'],
  ['grayscale', 'Grayscale'], ['bw', 'B&W'], ['whiteboard', 'Whiteboard'], ['faded', 'Faded Text'],
  ['vivid', 'Vivid'], ['screen', 'Screen'],
] as const
export type FilterId = (typeof FILTERS)[number][0]
export type Adjust = { intensity: number; brightness: number; contrast: number; saturation: number; sharpness: number }
export const DEFAULT_ADJUST: Adjust = { intensity: 100, brightness: 0, contrast: 0, saturation: 0, sharpness: 0 }

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b

/** Brightness of the paper around each pixel: block maxima, smoothed by bilinear sampling. */
function lighting(px: Uint8ClampedArray, w: number, h: number) {
  const cell = Math.max(8, Math.round(Math.max(w, h) / 32))
  const cw = Math.ceil(w / cell), ch = Math.ceil(h / cell), grid = new Float32Array(cw * ch)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, c = ((y / cell) | 0) * cw + ((x / cell) | 0)
    grid[c] = Math.max(grid[c], luma(px[i], px[i + 1], px[i + 2]))
  }
  return (x: number, y: number) => {
    const gx = Math.min(cw - 1, Math.max(0, x / cell - 0.5)), gy = Math.min(ch - 1, Math.max(0, y / cell - 0.5))
    const x0 = gx | 0, y0 = gy | 0, x1 = Math.min(cw - 1, x0 + 1), y1 = Math.min(ch - 1, y0 + 1)
    const fx = gx - x0, fy = gy - y0
    const top = grid[y0 * cw + x0] * (1 - fx) + grid[y0 * cw + x1] * fx
    const bottom = grid[y1 * cw + x0] * (1 - fx) + grid[y1 * cw + x1] * fx
    return Math.max(40, top * (1 - fy) + bottom * fy)
  }
}

function pickAuto(px: Uint8ClampedArray): FilterId {
  let colour = 0, light = 0
  const n = px.length / 4
  for (let i = 0; i < px.length; i += 4) {
    if (Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) > 50) colour++
    light += luma(px[i], px[i + 1], px[i + 2])
  }
  if (colour / n > 0.08) return 'magic'
  return light / n > 120 ? 'grayscale' : 'natural'
}

/** Edits RGBA pixels in place. */
export function applyFilter(px: Uint8ClampedArray, w: number, h: number, id: FilterId, a: Adjust) {
  const filter = id === 'auto' ? pickAuto(px) : id
  const source = px.slice()
  const flatten = ['magic', 'natural', 'grayscale', 'bw', 'whiteboard', 'faded'].includes(filter)
  const light = flatten ? lighting(source, w, h) : null
  const mix = a.intensity / 100
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    let r = source[i], g = source[i + 1], b = source[i + 2]
    if (light) {
      const gain = 245 / light(x, y), amount = filter === 'natural' ? 0.6 : 1
      const k = 1 + (gain - 1) * amount
      r *= k; g *= k; b *= k
    }
    const tone = (contrast: number, saturation: number, lift = 0) => {
      const l = luma(r, g, b)
      r = (l + (r - l) * saturation - 128) * contrast + 128 + lift
      g = (l + (g - l) * saturation - 128) * contrast + 128 + lift
      b = (l + (b - l) * saturation - 128) * contrast + 128 + lift
    }
    if (filter === 'magic') tone(1.25, 1.3)
    if (filter === 'natural') tone(1.05, 1)
    if (filter === 'grayscale') tone(1.2, 0)
    if (filter === 'bw') r = g = b = luma(r, g, b) > 180 ? 255 : 0
    if (filter === 'whiteboard') tone(1.6, 1.5, 15)
    if (filter === 'faded') { tone(1, 0); r = g = b = 255 * (Math.max(0, r) / 255) ** 2.4 }
    if (filter === 'vivid') tone(1.2, 1.6)
    if (filter === 'screen') tone(1.15, 0.85, -4)
    // intensity blends between the capture and the filtered look
    if (filter !== 'original') {
      r = source[i] + (r - source[i]) * mix
      g = source[i + 1] + (g - source[i + 1]) * mix
      b = source[i + 2] + (b - source[i + 2]) * mix
    }
    if (a.brightness || a.contrast || a.saturation) tone(1 + a.contrast / 100, 1 + a.saturation / 100, a.brightness)
    px[i] = r; px[i + 1] = g; px[i + 2] = b
  }
  if (a.sharpness > 0) sharpen(px, w, h, a.sharpness / 100)
}

function sharpen(px: Uint8ClampedArray, w: number, h: number, amount: number) {
  const s = px.slice()
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0; c < 3; c++) {
    const i = (y * w + x) * 4 + c
    px[i] = s[i] + amount * (4 * s[i] - s[i - 4] - s[i + 4] - s[i - w * 4] - s[i + w * 4])
  }
}
