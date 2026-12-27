import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { unzlibSync } from 'fflate'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { buildPdf, DEFAULT_PDF } from './pdf'

const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), c => c.charCodeAt(0))
const word = (t: string, x: number) => ({ t, x, y: 0.1, w: 0.2, h: 0.03, line: 0 })
const extract = async (data: Uint8Array) => {
  const pdf = await pdfjs.getDocument({ data }).promise
  return (await (await pdf.getPage(1)).getTextContent()).items.map(i => 'str' in i ? i.str : '').join('')
}

const utf16 = (s: string) => [...Array(s.length)].map((_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase()
const streams = (pdf: Uint8Array) => {
  const raw = Buffer.from(pdf).toString('latin1')
  return [...raw.matchAll(/stream\r?\n([\s\S]*?)endstream/g)].map(m => { try { return Buffer.from(unzlibSync(Buffer.from(m[1], 'latin1'))).toString('latin1') } catch { return '' } }).join('\n')
}

describe('searchable PDF', () => {
  it('carries Latin and Indic words', async () => {
    const font = (name: string) => new Uint8Array(readFileSync(`public/ocr/${name}.ttf`))
    const samples = { devanagari: 'घर', bengali: 'বাড়ি', gurmukhi: 'ਘਰ', gujarati: 'ઘર', oriya: 'ଘର', tamil: 'வீடு', telugu: 'ఇల్లు', kannada: 'ಮನೆ', malayalam: 'വീട്' }
    const fonts = Object.fromEntries(Object.keys(samples).map(s => [s, font(s)]))
    const words = ['landlord', 'señor', ...Object.values(samples), '漢字'].map((t, i) => word(t, i * 0.08))
    const bytes = await buildPdf([jpeg], DEFAULT_PDF, { words: [words], fonts })
    const latin = await extract(bytes.slice())
    for (const t of ['landlord', 'señor']) expect(latin).toContain(t)
    // Indic words are stored as ActualText, which pdf.js does not read, so look in the page itself
    const page = streams(bytes).toUpperCase()
    for (const t of Object.values(samples)) expect(page).toContain(utf16(`${t} `))
  })
  it('has no text without a layer', async () => expect(await extract(await buildPdf([jpeg], DEFAULT_PDF))).toBe(''))
})
