import { describe, expect, it } from 'vitest'
import { PDFDocument } from '@cantoo/pdf-lib'
import { everyN, merge, pageCount, parseRanges, placement, protect, split, stampAll, unlock, watermark } from './pdftools'

const make = async (pages: number) => {
  const pdf = await PDFDocument.create()
  for (let i = 0; i < pages; i++) pdf.addPage([200, 300])
  return pdf.save()
}
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0))

describe('pdf tools', () => {
  it('reads page ranges and rejects bad ones', () => {
    expect(parseRanges('1-3, 6, 8-7', 8)).toEqual([[1, 2, 3], [6], [8, 7]])
    expect(parseRanges('0-2', 8)).toBeNull()
    expect(parseRanges('9', 8)).toBeNull()
    expect(parseRanges('a', 8)).toBeNull()
  })
  it('cuts every N pages', () => expect(everyN(5, 2)).toEqual([[1, 2], [3, 4], [5]]))
  it('merges and splits', async () => {
    const merged = await merge([await make(2), await make(3)])
    expect(await pageCount(merged)).toBe(5)
    const parts = await split(merged, [[1, 2], [5]])
    expect(await Promise.all(parts.map(p => pageCount(p)))).toEqual([2, 1])
  })
  it('locks with AES-256 and unlocks again', async () => {
    const locked = await protect(await make(2), 'kite-123', true)
    const raw = new TextDecoder('latin1').decode(locked)
    expect(raw).toContain('/AESV3')
    await expect(PDFDocument.load(locked)).rejects.toThrow()
    await expect(unlock(locked, 'wrong')).rejects.toThrow()
    const open = await unlock(locked, 'kite-123')
    expect(new TextDecoder('latin1').decode(open)).not.toContain('/Encrypt')
    expect(await pageCount(open)).toBe(2)
  })
  it('places images on rotated pages', () => {
    const box = { x: 0, y: 0, width: 200, height: 300 }
    expect(placement(box, 0, 100, 150, 20, 10, 0)).toEqual({ x: 90, y: 145, rotate: 0 })
    // shown 300 wide by 200 high; visual bottom-left (10, 20) is user (200-20, 10)
    expect(placement(box, 90, 20, 25, 20, 10, 0)).toEqual({ x: 180, y: 10, rotate: 90 })
  })
  it('stamps watermarks and signature marks', async () => {
    const pdf = await make(2)
    const marked = await watermark(pdf, png, { tiled: true, diagonal: true, size: 30, opacity: 30, firstOnly: false })
    expect(marked.length).toBeGreaterThan(pdf.length)
    expect(await pageCount(await stampAll(pdf, [{ page: 1, x: 0.1, y: 0.1, w: 0.3, h: 0.1, png }]))).toBe(2)
  })
})
