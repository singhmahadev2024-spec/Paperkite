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

/** Largest bright region on a darker background (Otsu threshold, then extreme corners). */
export function detectQuad(px: Uint8ClampedArray, w: number, h: number): Quad | null {
  const gray = new Uint8Array(w * h), hist = new Array(256).fill(0)
  for (let i = 0; i < w * h; i++) {
    gray[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000
    hist[gray[i]]++
  }
  const total = gray.reduce((a, b) => a + b, 0)
  let sum = 0, n = 0, best = 0, threshold = -1
  for (let t = 0; t < 256; t++) {
    n += hist[t]; sum += t * hist[t]
    if (!n || n === w * h) continue
    const score = n * (w * h - n) * (sum / n - (total - sum) / (w * h - n)) ** 2
    if (score > best) { best = score; threshold = t }
  }
  if (threshold < 0) return null
  const seen = new Uint8Array(w * h)
  let region: number[] = []
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || gray[s] <= threshold) continue
    const found = [s]; seen[s] = 1
    for (let k = 0; k < found.length; k++) {
      const i = found[k], x = i % w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < w * h && !seen[j] && gray[j] > threshold) { seen[j] = 1; found.push(j) }
      }
    }
    if (found.length > region.length) region = found
  }
  if (region.length < w * h * 0.15) return null
  const pick = (score: (x: number, y: number) => number) => {
    let bx = 0, by = 0, b = -Infinity
    for (const i of region) {
      const x = i % w, y = (i / w) | 0, v = score(x, y)
      if (v > b) { b = v; bx = x; by = y }
    }
    return { x: bx, y: by }
  }
  const tl = pick((x, y) => -x - y), tr = pick((x, y) => x - y), br = pick((x, y) => x + y), bl = pick((x, y) => y - x)
  return [
    { x: tl.x / w, y: tl.y / h }, { x: (tr.x + 1) / w, y: tr.y / h },
    { x: (br.x + 1) / w, y: (br.y + 1) / h }, { x: bl.x / w, y: (bl.y + 1) / h },
  ]
}
