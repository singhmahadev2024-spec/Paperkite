import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { buildPdf, DEFAULT_PDF } from './pdf'

const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), c => c.charCodeAt(0))
const word = (t: string, x: number) => ({ t, x, y: 0.1, w: 0.2, h: 0.03, line: 0 })
const extract = async (data: Uint8Array) => {
  const pdf = await pdfjs.getDocument({ data }).promise
  return (await (await pdf.getPage(1)).getTextContent()).items.map(i => 'str' in i ? i.str : '').join('')
}

describe('searchable PDF', () => {
  it('carries English and Hindi words', async () => {
    const devanagari = new Uint8Array(readFileSync('public/ocr/devanagari.ttf'))
    const bytes = await buildPdf([jpeg], DEFAULT_PDF, { words: [[word('landlord', 0.1), word('घर', 0.4), word('漢字', 0.7)]], devanagari })
    const text = await extract(bytes)
    expect(text).toContain('landlord')
    expect(text).toContain('घर')
  })
  it('has no text without a layer', async () => expect(await extract(await buildPdf([jpeg], DEFAULT_PDF))).toBe(''))
})
