import { degrees, PDFDocument, type PDFPage } from '@cantoo/pdf-lib'

/** "1-3, 6, 8-7" becomes [[1,2,3],[6],[8,7]]. Null when anything is invalid. */
export function parseRanges(text: string, count: number): number[][] | null {
  const out: number[][] = []
  for (const part of text.split(',').map(p => p.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part)
    if (!m) return null
    const a = Number(m[1]), b = Number(m[2] ?? m[1])
    if (a < 1 || b < 1 || a > count || b > count) return null
    out.push(Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a < b ? a + i : a - i))
  }
  return out.length ? out : null
}

export const everyN = (count: number, n: number) =>
  Array.from({ length: Math.ceil(count / Math.max(1, n)) }, (_, i) =>
    Array.from({ length: Math.min(Math.max(1, n), count - i * Math.max(1, n)) }, (_, k) => i * Math.max(1, n) + k + 1))

const load = (bytes: Uint8Array, password?: string) => PDFDocument.load(bytes.slice(), password ? { password } : {})

export const pageCount = async (bytes: Uint8Array, password?: string) => (await load(bytes, password)).getPageCount()

export async function merge(files: Uint8Array[]) {
  const out = await PDFDocument.create()
  for (const bytes of files) {
    const src = await load(bytes)
    for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page)
  }
  return out.save()
}

/** One output file per group of 1-based page numbers. */
export async function split(bytes: Uint8Array, groups: number[][]) {
  const src = await load(bytes)
  return Promise.all(groups.map(async group => {
    const out = await PDFDocument.create()
    for (const page of await out.copyPages(src, group.map(n => n - 1))) out.addPage(page)
    return out.save()
  }))
}

export async function protect(bytes: Uint8Array, password: string, restrictEditing: boolean) {
  const pdf = await load(bytes)
  pdf.encrypt({
    userPassword: password,
    // without a separate random owner password, the opener would also get owner rights
    ownerPassword: restrictEditing ? crypto.randomUUID() : password,
    permissions: restrictEditing
      ? { printing: 'highResolution', copying: true, modifying: false, annotating: false, fillingForms: false, documentAssembly: false }
      : { printing: 'highResolution', copying: true, modifying: true, annotating: true, fillingForms: true, documentAssembly: true },
  })
  return pdf.save()
}

/** Copy the pages into a fresh file so no encryption settings survive. */
export async function unlock(bytes: Uint8Array, password: string) {
  const src = await load(bytes, password), out = await PDFDocument.create()
  for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page)
  return out.save()
}

/** Page size as the reader sees it, after /Rotate. */
export function visualSize(page: PDFPage) {
  const { width, height } = page.getCropBox(), turned = page.getRotation().angle % 180 !== 0
  return { width: turned ? height : width, height: turned ? width : height }
}

/**
 * Where to draw a w*h image so that it appears centred on (cu, cv) of the page as seen
 * (origin bottom-left), tilted counter-clockwise by angle.
 */
export function placement(box: { x: number; y: number; width: number; height: number }, rotation: number, cu: number, cv: number, w: number, h: number, angle: number) {
  const r = ((rotation % 360) + 360) % 360, t = angle * Math.PI / 180
  const u = cu - (w / 2) * Math.cos(t) + (h / 2) * Math.sin(t)
  const v = cv - (w / 2) * Math.sin(t) - (h / 2) * Math.cos(t)
  const [x, y] = r === 90 ? [box.width - v, u] : r === 180 ? [box.width - u, box.height - v] : r === 270 ? [v, box.height - u] : [u, v]
  return { x: box.x + x, y: box.y + y, rotate: angle + r }
}

export type WatermarkOptions = { tiled: boolean; diagonal: boolean; size: number; opacity: number; firstOnly: boolean }

/** png is the stamp text already drawn as an image, so any script works. size is the width as % of the page. */
export async function watermark(bytes: Uint8Array, png: Uint8Array, o: WatermarkOptions) {
  const pdf = await load(bytes), image = await pdf.embedPng(png)
  for (const page of o.firstOnly ? pdf.getPages().slice(0, 1) : pdf.getPages()) {
    const view = visualSize(page), angle = o.diagonal ? Math.atan2(view.height, view.width) * 180 / Math.PI : 0
    const t = angle * Math.PI / 180
    let w = view.width * o.size / 100, h = w * image.height / image.width
    const spots: [number, number][] = []
    if (o.tiled) {
      // even rows laid out along the stamp angle
      const reach = Math.hypot(view.width, view.height) / 2, stepU = w * 1.4, stepV = h * 4
      for (let row = -Math.ceil(reach / stepV); row <= Math.ceil(reach / stepV); row++)
        for (let col = -Math.ceil(reach / stepU); col <= Math.ceil(reach / stepU); col++) {
          const a = col * stepU + (row % 2 ? stepU / 2 : 0), b = row * stepV
          spots.push([view.width / 2 + a * Math.cos(t) - b * Math.sin(t), view.height / 2 + a * Math.sin(t) + b * Math.cos(t)])
        }
    } else {
      // shrink until the rotated stamp fits on the page
      const fit = Math.min(1, view.width / (w * Math.cos(t) + h * Math.sin(t)), view.height / (w * Math.sin(t) + h * Math.cos(t)))
      w *= fit; h *= fit
      spots.push([view.width / 2, view.height / 2])
    }
    for (const [cu, cv] of spots) {
      const p = placement(page.getCropBox(), page.getRotation().angle, cu, cv, w, h, angle)
      page.drawImage(image, { x: p.x, y: p.y, width: w, height: h, rotate: degrees(p.rotate), opacity: o.opacity / 100 })
    }
  }
  return pdf.save()
}

/** x, y, w, h are fractions of the page as seen, origin top-left. */
export type Stamp = { page: number; x: number; y: number; w: number; h: number; png: Uint8Array }

export async function stampAll(bytes: Uint8Array, stamps: Stamp[]) {
  const pdf = await load(bytes)
  for (const s of stamps) {
    const page = pdf.getPages()[s.page], view = visualSize(page), image = await pdf.embedPng(s.png)
    const w = s.w * view.width, h = s.h * view.height
    const p = placement(page.getCropBox(), page.getRotation().angle, s.x * view.width + w / 2, view.height - s.y * view.height - h / 2, w, h, 0)
    page.drawImage(image, { x: p.x, y: p.y, width: w, height: h, rotate: degrees(p.rotate) })
  }
  return pdf.save()
}
