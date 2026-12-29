export type Point = { x: number; y: number }
/** Corners in order: top-left, top-right, bottom-right, bottom-left. Values are 0..1 of the source image. */
export type Quad = [Point, Point, Point, Point]

export const fullQuad = (): Quad => [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]

/** 3x3 matrix mapping a w*h rectangle onto the quad (given in source pixels). */
export function homography(w: number, h: number, q: Quad): number[] {
  const from = [[0, 0], [w, 0], [w, h], [0, h]]
  const m: number[][] = []
  from.forEach(([x, y], i) => {
    const { x: u, y: v } = q[i]
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    m.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  })
  // Gauss-Jordan elimination with partial pivoting
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r
    ;[m[c], m[p]] = [m[p], m[c]]
    for (let r = 0; r < 8; r++) {
      if (r === c) continue
      const f = m[r][c] / m[c][c]
      for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k]
    }
  }
  return [...m.map((row, i) => row[8] / row[i]), 1]
}

export function apply(h: number[], x: number, y: number): Point {
  const d = h[6] * x + h[7] * y + h[8]
  return { x: (h[0] * x + h[1] * y + h[2]) / d, y: (h[3] * x + h[4] * y + h[5]) / d }
}

export function outputSize(q: Quad, width: number, height: number) {
  const len = (a: Point, b: Point) => Math.hypot((a.x - b.x) * width, (a.y - b.y) * height)
  return {
    w: Math.max(1, Math.round(Math.max(len(q[0], q[1]), len(q[3], q[2])))),
    h: Math.max(1, Math.round(Math.max(len(q[0], q[3]), len(q[1], q[2])))),
  }
}

/** Rotate the quad together with its image by quarter turns clockwise. */
export function rotateQuad(q: Quad, turns: number): Quad {
  let out = q
  for (let t = 0; t < ((turns % 4) + 4) % 4; t++) {
    const r = out.map(p => ({ x: 1 - p.y, y: p.x }))
    out = [r[3], r[0], r[1], r[2]]
  }
  return out
}

/** Otsu's threshold: the grey level that best splits the picture into two groups. */
function otsu(gray: Uint8Array) {
  const hist = new Array(256).fill(0)
  let total = 0
  for (const g of gray) { hist[g]++; total += g }
  let sum = 0, n = 0, best = 0, threshold = -1
  for (let t = 0; t < 256; t++) {
    n += hist[t]; sum += t * hist[t]
    if (!n || n === gray.length) continue
    const score = n * (gray.length - n) * (sum / n - (total - sum) / (gray.length - n)) ** 2
    if (score > best) { best = score; threshold = t }
  }
  return threshold
}

/** Biggest 4-connected group of pixels that pass the test. */
function largest(w: number, h: number, inside: (i: number) => boolean) {
  const seen = new Uint8Array(w * h)
  let region: number[] = []
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !inside(s)) continue
    const found = [s]; seen[s] = 1
    for (let k = 0; k < found.length; k++) {
      const i = found[k], x = i % w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < w * h && !seen[j] && inside(j)) { seen[j] = 1; found.push(j) }
      }
    }
    if (found.length > region.length) region = found
  }
  return region
}

/** Smoothed grey picture and the strength of the edge at each pixel. */
function edges(px: Uint8ClampedArray, w: number, h: number) {
  const raw = new Uint8Array(w * h), gray = new Uint8Array(w * h), grad = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) raw[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000
  const at = (a: Uint8Array, x: number, y: number) => a[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += at(raw, x + dx, y + dy)
    gray[y * w + x] = sum / 9
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    grad[y * w + x] = Math.hypot(at(gray, x + 1, y) - at(gray, x - 1, y), at(gray, x, y + 1) - at(gray, x, y - 1))
  return { gray, grad }
}

/** Extreme points of a region, as a quad in pixel coordinates. */
function corners(region: number[], w: number): Point[] {
  const best = [-Infinity, -Infinity, -Infinity, -Infinity], out: Point[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0 }))
  for (const i of region) {
    const x = i % w, y = (i / w) | 0
    const scores = [-x - y, x - y, x + y, y - x]
    for (let k = 0; k < 4; k++) if (scores[k] > best[k]) { best[k] = scores[k]; out[k] = { x, y } }
  }
  // the far sides are one past the last pixel
  out[1].x++; out[2].x++; out[2].y++; out[3].y++
  return out
}

/** Share of points along each side that sit on a real edge. The picture's own border counts as half. */
function support(q: Point[], grad: Float32Array, w: number, h: number) {
  return q.map((a, k) => {
    const b = q[(k + 1) % 4], nx = b.y - a.y, ny = a.x - b.x, len = Math.hypot(nx, ny) || 1
    let hit = 0
    const samples = 24
    for (let s = 1; s <= samples; s++) {
      const t = s / (samples + 1), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t
      if (x <= 2 || y <= 2 || x >= w - 2 || y >= h - 2) { hit += 0.5; continue }
      for (let d = -3; d <= 3; d++) {
        const px = Math.round(x + nx / len * d), py = Math.round(y + ny / len * d)
        if (px >= 0 && py >= 0 && px < w && py < h && grad[py * w + px] >= 18) { hit++; break }
      }
    }
    return hit / samples
  })
}

const areaOf = (q: Point[]) => Math.abs(q.reduce((sum, a, k) => sum + a.x * q[(k + 1) % 4].y - q[(k + 1) % 4].x * a.y, 0)) / 2
const convex = (q: Point[]) => new Set(q.map((a, k) => {
  const b = q[(k + 1) % 4], c = q[(k + 2) % 4]
  return Math.sign((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x))
})).size === 1

/**
 * Find the page. Several ways of splitting it from its background each propose an outline
 * (brighter than the desk, darker than the desk, or closed in by edges), and the outline that
 * follows real edges best, and is well filled, wins.
 */
export function detectQuad(px: Uint8ClampedArray, w: number, h: number): Quad | null {
  const { gray, grad } = edges(px, w, h)
  const t = otsu(gray)
  if (t < 0) return null
  // background: everything reachable from the picture's border without crossing an edge
  const outside = new Uint8Array(w * h), queue: number[] = []
  const visit = (i: number) => { if (!outside[i] && grad[i] < 14) { outside[i] = 1; queue.push(i) } }
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1) }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k], x = i % w
    if (x > 0) visit(i - 1)
    if (x < w - 1) visit(i + 1)
    if (i >= w) visit(i - w)
    if (i < w * (h - 1)) visit(i + w)
  }
  const tests: ((i: number) => boolean)[] = [
    i => gray[i] > t, i => gray[i] > t + 24, i => gray[i] > t - 24, i => gray[i] <= t, i => !outside[i],
  ]
  let best: Point[] | null = null, top = 0
  for (const inside of tests) {
    const region = largest(w, h, inside)
    if (region.length < w * h * 0.12) continue
    const q = corners(region, w), area = areaOf(q)
    if (area < w * h * 0.15 || area > w * h * 0.985 || !convex(q)) continue
    const fill = Math.min(1, region.length / area)
    // print inside the page leaves holes, so a page need not be solid
    if (fill < 0.6) continue
    const sides = support(q, grad, w, h), weakest = Math.min(...sides)
    if (weakest < 0.35) continue
    const score = weakest + sides.reduce((a, b) => a + b, 0) / 4 + fill + Math.sqrt(area / (w * h))
    if (score > top) { top = score; best = q }
  }
  return best && best.map(p => ({ x: Math.min(1, p.x / w), y: Math.min(1, p.y / h) })) as Quad
}
