import { describe, expect, it } from 'vitest'
import { PDFDocument } from '@cantoo/pdf-lib'
import { clampZoom, remember, swipe } from './core/gesture'
import { buildPdf, DEFAULT_PDF } from './pdf'

describe('preview gestures and recents', () => {
  it('turns pages only on clear horizontal drags', () => expect([swipe(-90, 10), swipe(90, 0), swipe(30, 0), swipe(80, 70)]).toEqual([1, -1, 0, 0]))
  it('limits zoom', () => expect([clampZoom(0.4), clampZoom(9)]).toEqual([1, 4]))
  it('keeps the latest first without repeats', () => expect(remember(['a', 'b', 'c'], 'c', 2)).toEqual(['c', 'a']))
  it('lays a book out as facing pages on landscape sheets', async () => {
    const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), c => c.charCodeAt(0))
    const pdf = await PDFDocument.load(await buildPdf([jpeg, jpeg, jpeg], { ...DEFAULT_PDF, book: true }))
    expect(pdf.getPageCount()).toBe(2)
    expect(pdf.getPage(0).getWidth()).toBeGreaterThan(pdf.getPage(0).getHeight())
  })
})
