import { apply, detectQuad, fullQuad, homography, outputSize, type Quad } from './core/geometry'
import { applyFilter, DEFAULT_ADJUST } from './core/filters'
import type { Page } from './core/library'
import { getImage, putImage } from './db'
import { markImage } from './marks'

const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: Math.max(1, w | 0), height: Math.max(1, h | 0) })
const context = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!

export const toBlob = (c: HTMLCanvasElement, quality = 0.9) =>
  new Promise<Blob>((resolve, reject) => c.toBlob(b => b ? resolve(b) : reject(new Error('Could not encode the image')), 'image/jpeg', quality))

/** The stored capture, rotated, no larger than maxSide. */
export async function source(imageId: string, turns: number, maxSide: number) {
  const bitmap = await createImageBitmap(await getImage(imageId))
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = bitmap.width * k, h = bitmap.height * k, side = turns % 2 !== 0
  const out = canvas(side ? h : w, side ? w : h), c = context(out)
  c.translate(out.width / 2, out.height / 2)
  c.rotate(turns * Math.PI / 2)
  c.drawImage(bitmap, -w / 2, -h / 2, w, h)
  bitmap.close()
  return out
}

export async function detect(imageId: string, turns: number): Promise<Quad | null> {
  const small = await source(imageId, turns, 300)
  return detectQuad(context(small).getImageData(0, 0, small.width, small.height).data, small.width, small.height)
}

export async function renderPage(page: Page, maxSide: number) {
  const src = await source(page.imageId, page.turns, maxSide)
  const data = context(src).getImageData(0, 0, src.width, src.height)
  const size = outputSize(page.quad, src.width, src.height)
  const w = size.w, h = page.aspect ? Math.round(size.w / page.aspect) : size.h
  const out = canvas(w, h), oc = context(out), result = oc.createImageData(out.width, out.height)
  const m = homography(out.width, out.height, page.quad.map(p => ({ x: p.x * src.width, y: p.y * src.height })) as Quad)
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) {
    const p = apply(m, x + 0.5, y + 0.5)
    const sx = Math.min(src.width - 1, Math.max(0, p.x - 0.5)), sy = Math.min(src.height - 1, Math.max(0, p.y - 0.5))
    const x0 = sx | 0, y0 = sy | 0, x1 = Math.min(src.width - 1, x0 + 1), y1 = Math.min(src.height - 1, y0 + 1)
    const fx = sx - x0, fy = sy - y0, i = (y * out.width + x) * 4
    for (let c = 0; c < 4; c++) {
      const at = (px: number, py: number) => data.data[(py * src.width + px) * 4 + c]
      result.data[i + c] = (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy
    }
  }
  applyFilter(result.data, out.width, out.height, page.filter, page.adjust)
  oc.putImageData(result, 0, 0)
  for (const m of page.marks ?? []) oc.drawImage(await markImage(m), m.x * out.width, m.y * out.height, m.w * out.width, m.h * out.height)
  return out
}

export async function importImage(file: Blob): Promise<Page> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, 2480 / Math.max(bitmap.width, bitmap.height))
  const c = canvas(bitmap.width * k, bitmap.height * k)
  context(c).drawImage(bitmap, 0, 0, c.width, c.height)
  bitmap.close()
  const imageId = crypto.randomUUID()
  await putImage(imageId, await toBlob(c, 0.92))
  const quad = await detect(imageId, 0)
  return { id: crypto.randomUUID(), imageId, quad: quad ?? fullQuad(), turns: 0, filter: 'auto', adjust: { ...DEFAULT_ADJUST }, needsReview: !quad }
}
