import { describe, expect, it } from 'vitest'
import { homography, apply, outputSize, detectQuad, fullQuad, rotateQuad } from './core/geometry'
import { FILTERS, applyFilter, DEFAULT_ADJUST } from './core/filters'
import { fillTemplate, uniqueName } from './core/naming'
import { splitPages, sortDocs, matches, expired, move, type Doc } from './core/library'

const doc = (name: string, over: Partial<Doc> = {}): Doc => ({
  id: name, name, folderId: null, tags: [], pages: [], created: 0, updated: 0, deletedAt: null, ...over,
})

describe('geometry', () => {
  it('maps the unit corners onto the quad', () => {
    const quad = [{ x: 10, y: 20 }, { x: 110, y: 30 }, { x: 100, y: 200 }, { x: 5, y: 180 }] as const
    const h = homography(100, 150, [...quad])
    const corners = [[0, 0], [100, 0], [100, 150], [0, 150]]
    corners.forEach(([x, y], i) => {
      const p = apply(h, x, y)
      expect(p.x).toBeCloseTo(quad[i].x)
      expect(p.y).toBeCloseTo(quad[i].y)
    })
  })
  it('sizes output from the longest edges', () => {
    expect(outputSize(fullQuad(), 400, 300)).toEqual({ w: 400, h: 300 })
  })
  it('rotating four times returns the same quad', () => {
    let q = fullQuad()
    q[0] = { x: 0.1, y: 0.2 }
    const start = q
    for (let i = 0; i < 4; i++) q = rotateQuad(q, 1)
    q.forEach((p, i) => { expect(p.x).toBeCloseTo(start[i].x); expect(p.y).toBeCloseTo(start[i].y) })
  })
  it('finds a bright sheet on a dark desk', () => {
    const w = 100, h = 100, px = new Uint8ClampedArray(w * h * 4).fill(30)
    for (let y = 20; y < 80; y++) for (let x = 25; x < 75; x++) px.fill(230, (y * w + x) * 4, (y * w + x) * 4 + 4)
    const q = detectQuad(px, w, h)!
    expect(q[0].x).toBeCloseTo(0.25, 1)
    expect(q[2].y).toBeCloseTo(0.8, 1)
  })
  const scene = (desk: (x: number, y: number) => number, paper: (x: number, y: number) => number) => {
    const w = 120, h = 160, px = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const inside = x >= 24 && x < 96 && y >= 32 && y < 128
      // lines of print
      const v = inside ? (y % 12 < 2 && x > 34 && x < 86 ? 60 : paper(x, y)) : desk(x, y)
      px.set([v, v, v, 255], (y * w + x) * 4)
    }
    return detectQuad(px, w, h)!
  }
  const near = (q: ReturnType<typeof scene>) => {
    expect(q).toBeTruthy()
    for (const [p, x, y] of [[q[0], 0.2, 0.2], [q[1], 0.8, 0.2], [q[2], 0.8, 0.8], [q[3], 0.2, 0.8]] as const) {
      expect(Math.abs(p.x - x)).toBeLessThan(0.05)
      expect(Math.abs(p.y - y)).toBeLessThan(0.05)
    }
  }
  it('finds a white sheet on a pale desk', () => near(scene(() => 185, () => 235)))
  it('finds a dark page on a light desk', () => near(scene(() => 215, () => 90)))
  it('copes with light falling off across the picture', () => near(scene((x, y) => 40 + x, (x, y) => 250 - y / 2)))
  it('ignores a small bright object beside the page', () => near(scene((x, y) => x > 104 && y < 20 ? 250 : 45, () => 225)))
  it('reports nothing on plain noise', () => {
    let seed = 1
    expect(scene(() => (seed = (seed * 75) % 65537) % 256, () => (seed = (seed * 75) % 65537) % 256)).toBeNull()
  })
  it('reports nothing on a blank frame', () => {
    expect(detectQuad(new Uint8ClampedArray(100 * 100 * 4).fill(40), 100, 100)).toBeNull()
  })
})

describe('filters', () => {
  const sample = () => new Uint8ClampedArray([200, 120, 40, 255, 60, 60, 60, 255, 240, 240, 230, 255, 10, 20, 30, 255])
  it('offers ten presets', () => expect(FILTERS).toHaveLength(10))
  it('leaves Original untouched', () => {
    const px = sample(); applyFilter(px, 2, 2, 'original', DEFAULT_ADJUST)
    expect(px).toEqual(sample())
  })
  it('makes Grayscale neutral and B&W two-tone', () => {
    const g = sample(); applyFilter(g, 2, 2, 'grayscale', DEFAULT_ADJUST)
    expect(g[0]).toBe(g[1])
    const b = sample(); applyFilter(b, 2, 2, 'bw', DEFAULT_ADJUST)
    for (let i = 0; i < b.length; i += 4) expect([0, 255]).toContain(b[i])
  })
  it('does nothing at zero intensity', () => {
    const px = sample(); applyFilter(px, 2, 2, 'vivid', { ...DEFAULT_ADJUST, intensity: 0 })
    expect(px).toEqual(sample())
  })
})

describe('naming', () => {
  const at = new Date(2026, 11, 26, 14, 5)
  it('fills placeholders', () => expect(fillTemplate('Bill {date} {time}', at, [])).toBe('Bill 2026-12-26 14.05'))
  it('counts {n} past existing names', () => expect(fillTemplate('Scan {n}', at, ['Scan 1'])).toBe('Scan 2'))
  it('avoids duplicates ignoring case', () => expect(uniqueName('Scan', ['scan', 'Scan (2)'])).toBe('Scan (3)'))
})

describe('library', () => {
  it('splits pages at the chosen gaps', () => expect(splitPages([1, 2, 3, 4], [1, 3])).toEqual([[1], [2, 3], [4]]))
  it('sorts by name both ways', () => {
    const docs = [doc('b'), doc('A')]
    expect(sortDocs(docs, 'name-asc').map(d => d.name)).toEqual(['A', 'b'])
    expect(sortDocs(docs, 'name-desc').map(d => d.name)).toEqual(['b', 'A'])
  })
  it('matches names and tags, with -word exclusions', () => {
    const d = doc('Rent agreement', { tags: ['home'] })
    expect(matches(d, 'rent home')).toBe(true)
    expect(matches(d, 'rent -home')).toBe(false)
  })
  it('expires trash after 30 days', () => expect(expired(doc('x', { deletedAt: 0 }), 31 * 864e5)).toBe(true))
  it('moves an item', () => expect(move([1, 2, 3], 0, 2)).toEqual([2, 3, 1]))
})

import { PDFDocument } from '@cantoo/pdf-lib'
import { buildPdf, DEFAULT_PDF } from './pdf'

describe('pdf export', () => {
  const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), c => c.charCodeAt(0))
  it('writes one sheet per page, or two per sheet', async () => {
    const one = await PDFDocument.load(await buildPdf([jpeg, jpeg, jpeg], DEFAULT_PDF))
    expect(one.getPageCount()).toBe(3)
    const two = await PDFDocument.load(await buildPdf([jpeg, jpeg, jpeg], { ...DEFAULT_PDF, perSheet: 2, numbers: true }))
    expect(two.getPageCount()).toBe(2)
  })
})
