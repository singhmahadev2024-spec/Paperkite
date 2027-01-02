import { describe, expect, it } from 'vitest'
import { cardGuide, HOLD_MS, idAspect, quality, signature, splitBook, startAuto, step, tallQuad } from './core/capture'
import { fullQuad, type Quad } from './core/geometry'
import { buildIdSheet } from './pdf'
import { PDFDocument } from '@cantoo/pdf-lib'

const flat = (value: number) => new Uint8ClampedArray(40 * 40 * 4).fill(value)
const checker = () => { const px = flat(200); for (let i = 0; i < 1600; i++) if ((i + ((i / 40) | 0)) % 2) px.fill(80, i * 4, i * 4 + 3); return px }

describe('capture', () => {
  it('spots dark, blurred and glaring frames', () => {
    expect(quality(flat(20), 40, 40)).toMatchObject({ dark: true, blurry: true })
    expect(quality(checker(), 40, 40)).toEqual({ dark: false, blurry: false, glare: false })
    expect(quality(flat(255), 40, 40).glare).toBe(true)
  })
  it('fires once after a steady hold, then waits for a new page', () => {
    const q = fullQuad(), a = signature(checker(), 40, 40), b = signature(flat(120), 40, 40)
    let r = step(startAuto(), q, a, true, 0)
    r = step(r.auto, q, a, true, HOLD_MS / 2)
    expect(r.progress).toBeCloseTo(0.5)
    r = step(r.auto, q, a, true, HOLD_MS)
    expect(r.fire).toBe(true)
    r = step(r.auto, q, a, true, HOLD_MS * 3)
    expect([r.fire, r.progress]).toEqual([false, 0])
    r = step(r.auto, q, b, true, HOLD_MS * 4)
    r = step(r.auto, q, b, true, HOLD_MS * 5)
    expect(r.fire).toBe(true)
  })
  it('restarts when the page moves or is not ready', () => {
    const q = fullQuad(), shifted = q.map(p => ({ x: p.x + 0.05, y: p.y })) as Quad, a = signature(checker(), 40, 40)
    let r = step(startAuto(), q, a, true, 0)
    expect(step(r.auto, shifted, a, true, HOLD_MS).fire).toBe(false)
    expect(step(r.auto, q, a, false, HOLD_MS).progress).toBe(0)
  })
  it('splits a book down the middle', () => {
    const [left, right] = splitBook(fullQuad())
    expect(left[1].x).toBeCloseTo(0.5)
    expect(right[0].x).toBeCloseTo(0.5)
  })
  it('knows card shapes', () => expect(idAspect('id1', true)).toBeCloseTo(0.63, 2))
  it('puts both card sides on one A4 sheet', async () => {
    const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), c => c.charCodeAt(0))
    const pdf = await PDFDocument.load(await buildIdSheet([jpeg, jpeg, jpeg], 'id1', false))
    expect(pdf.getPageCount()).toBe(2)
  })
})

describe('ID card help', () => {
  it('tells a standing card from a lying one, whatever shape the picture is', () => {
    const q = (w: number, h: number) => [{ x: 0.1, y: 0.1 }, { x: 0.1 + w, y: 0.1 }, { x: 0.1 + w, y: 0.1 + h }, { x: 0.1, y: 0.1 + h }] as Quad
    expect(tallQuad(q(0.6, 0.3), 0.75)).toBe(false)
    expect(tallQuad(q(0.3, 0.6), 0.75)).toBe(true)
    // equal fractions of a wide picture make a wide card
    expect(tallQuad(q(0.4, 0.4), 16 / 9)).toBe(false)
  })
  it('draws the guide inside the picture with the card shape', () => {
    for (const [aspect, frame] of [[1.586, 0.75], [1 / 1.586, 16 / 9], [1.586, 16 / 9]]) {
      const g = cardGuide(aspect, frame)
      expect(g.width * frame / g.height).toBeCloseTo(aspect)
      expect(g.x).toBeGreaterThanOrEqual(0.06); expect(g.y).toBeGreaterThanOrEqual(0.06)
    }
  })
})
