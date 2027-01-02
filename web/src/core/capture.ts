import { apply, homography, type Quad } from './geometry'

export type Mode = 'document' | 'id' | 'book'

/** Card sizes in millimetres, long side first. ID-1 covers most bank, licence and national ID cards. */
export const ID_SIZES = {
  id1: { label: 'Standard card (85.6 × 54 mm)', w: 85.6, h: 53.98 },
  passport: { label: 'Passport page (125 × 88 mm)', w: 125, h: 88 },
  id2: { label: 'ID-2 (105 × 74 mm)', w: 105, h: 74 },
} as const
export type IdSize = keyof typeof ID_SIZES

export const idAspect = (size: IdSize, portrait: boolean) => portrait ? ID_SIZES[size].h / ID_SIZES[size].w : ID_SIZES[size].w / ID_SIZES[size].h

/** Is the card standing up? `frame` is the picture's width divided by its height. */
export function tallQuad(q: Quad, frame: number) {
  const side = (a: number, b: number) => Math.hypot((q[a].x - q[b].x) * frame, q[a].y - q[b].y)
  return side(1, 2) + side(3, 0) > side(0, 1) + side(2, 3)
}

/** Where to hold a card: a centred box of the card's shape, in picture fractions. */
export function cardGuide(aspect: number, frame: number) {
  const height = 0.86 * frame / aspect, k = Math.min(1, 0.86 / height)
  const w = 0.86 * k, h = height * k
  return { x: (1 - w) / 2, y: (1 - h) / 2, width: w, height: h }
}

export type Quality = { dark: boolean; blurry: boolean; glare: boolean }

export function quality(px: Uint8ClampedArray, w: number, h: number): Quality {
  const gray = new Float32Array(w * h)
  let sum = 0, hot = 0
  for (let i = 0; i < w * h; i++) {
    gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]
    sum += gray[i]
    if (gray[i] >= 253) hot++
  }
  let total = 0, squares = 0, n = 0
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, l = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]
    total += l; squares += l * l; n++
  }
  return { dark: sum / (w * h) < 60, blurry: squares / n - (total / n) ** 2 < 20, glare: hot / (w * h) > 0.08 }
}

/** Coarse 12x12 brightness grid, used to notice that the page changed. */
export function signature(px: Uint8ClampedArray, w: number, h: number) {
  const out = new Array(144).fill(0), count = new Array(144).fill(0)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = ((y * 12 / h) | 0) * 12 + ((x * 12 / w) | 0)
    out[c] += px[(y * w + x) * 4 + 1]; count[c]++
  }
  return out.map((v, i) => v / Math.max(1, count[i]))
}

export const changed = (a: number[], b: number[]) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length > 6
export const moved = (a: Quad, b: Quad) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)))

export const HOLD_MS = 1500
export type Auto = { quad: Quad | null; since: number; last: { quad: Quad; sig: number[] } | null }
export const startAuto = (): Auto => ({ quad: null, since: 0, last: null })

/** Feed one frame. progress runs 0..1 while the page is held still; fire is true once. */
export function step(auto: Auto, quad: Quad | null, sig: number[], ready: boolean, now: number): { auto: Auto; progress: number; fire: boolean } {
  let { last } = auto
  // after a capture, wait until the page is taken away, moved or turned over
  if (last && (!quad || moved(quad, last.quad) > 0.08 || changed(sig, last.sig))) last = null
  if (!quad || !ready || last) return { auto: { quad: null, since: 0, last }, progress: 0, fire: false }
  if (!auto.quad || moved(quad, auto.quad) > 0.025) return { auto: { quad, since: now, last }, progress: 0, fire: false }
  const progress = Math.min(1, (now - auto.since) / HOLD_MS)
  if (progress < 1) return { auto: { ...auto, last }, progress, fire: false }
  return { auto: { quad: null, since: 0, last: { quad, sig } }, progress: 1, fire: true }
}

/** Cut an open book down its middle, following the perspective. */
export function splitBook(q: Quad): [Quad, Quad] {
  const m = homography(1, 1, q), top = apply(m, 0.5, 0), bottom = apply(m, 0.5, 1)
  return [[q[0], top, bottom, q[3]], [top, q[1], q[2], bottom]]
}

/** Is the page badly placed? Too small to read, or running off the picture. */
export function framing(q: Quad): 'closer' | 'back' | null {
  if (q.some(p => p.x < 0.008 || p.x > 0.992 || p.y < 0.008 || p.y > 0.992)) return 'back'
  const area = Math.abs(q.reduce((sum, p, i) => sum + p.x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * p.y, 0)) / 2
  return area < 0.15 ? 'closer' : null
}

/** Almost black and without any detail: something is over the lens. */
export function covered(px: Uint8ClampedArray) {
  let sum = 0, squares = 0
  const n = px.length / 4
  for (let i = 0; i < n; i++) { const v = px[i * 4 + 1]; sum += v; squares += v * v }
  return sum / n < 25 && squares / n - (sum / n) ** 2 < 30
}
