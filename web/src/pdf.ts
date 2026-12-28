import * as fontkit from 'fontkit'
import { PDFDocument, PDFHexString, PDFName, PDFOperator, PDFOperatorNames, StandardFonts, rgb, setTextRenderingMode, TextRenderingMode, beginText, endText, popGraphicsState, pushGraphicsState, setFontAndSize, setTextMatrix, showText, type PDFFont, type PDFPage } from '@cantoo/pdf-lib'
import type { Word } from './core/search'
import { scriptOf, type Script } from './core/languages'
import { ID_SIZES, type IdSize } from './core/capture'

export type PdfOptions = { size: 'fit' | keyof typeof SIZES; orientation: 'auto' | 'portrait' | 'landscape'; margin: number; numbers: boolean; perSheet: 1 | 2; book?: boolean; numberAt?: 'left' | 'center' | 'right' }
export const DEFAULT_PDF: PdfOptions = { size: 'a4', orientation: 'auto', margin: 24, numbers: false, perSheet: 1 }
export const SIZES = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008], a3: [841.89, 1190.55], a5: [419.53, 595.28], b4: [708.66, 1000.63], b5: [498.9, 708.66], tabloid: [792, 1224], executive: [522, 756] } as const

/** Recognised words for one page image, with a font for each Indic script among them. */
export type TextLayer = { words: Word[][]; fonts?: Partial<Record<Script, Uint8Array>> }
type Fonts = { latin: PDFFont } & Partial<Record<Script, PDFFont>>

/** Lay invisible words over the picture so the PDF can be searched and copied. */
function drawWords(page: PDFPage, words: Word[], box: { x: number; y: number; width: number; height: number }, fonts: Fonts) {
  page.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible))
  for (const w of words) {
    const script = scriptOf(w.t), font = script ? fonts[script] : fonts.latin
    if (!font) continue
    try {
      const size = Math.max(1, Math.min(w.h * box.height, w.w * box.width / font.widthOfTextAtSize(w.t, 1)))
      const x = box.x + w.x * box.width, y = box.y + box.height - (w.y + w.h * 0.8) * box.height
      if (!script) page.drawText(`${w.t} `, { x, y, size, font })
      else {
        // Indic glyphs are stored in drawing order, so also record the text as it reads.
        // The label must open and close inside the text block, or readers misplace the word.
        const glyphs = font.encodeText(w.t)
        page.pushOperators(
          pushGraphicsState(), beginText(), setFontAndSize(page.node.newFontDictionary(font.name, font.ref), size),
          setTextRenderingMode(TextRenderingMode.Invisible), setTextMatrix(1, 0, 0, 1, x, y),
          PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of('Span'), page.doc.context.obj({ ActualText: PDFHexString.fromText(`${w.t} `) }) as never]),
          showText(glyphs), PDFOperator.of(PDFOperatorNames.EndMarkedContent), endText(), popGraphicsState(),
        )
      }
    } catch { /* a character the font cannot encode: leave that word out */ }
  }
  page.pushOperators(setTextRenderingMode(TextRenderingMode.Fill))
}

export async function buildPdf(jpegs: Uint8Array[], options: PdfOptions, text?: TextLayer) {
  // a book is two facing pages on each landscape sheet, meeting at the spine
  const o: PdfOptions = options.book ? { ...options, perSheet: 2, orientation: 'landscape', size: options.size === 'fit' ? 'a4' : options.size } : options
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const fonts: Fonts = { latin: font }
  if (text?.fonts) {
    pdf.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0])
    for (const [script, bytes] of Object.entries(text.fonts)) fonts[script as Script] = await pdf.embedFont(bytes)
  }
  for (let i = 0; i < jpegs.length; i += o.perSheet) {
    const images = await Promise.all(jpegs.slice(i, i + o.perSheet).map(b => pdf.embedJpg(b)))
    const first = images[0]
    const foot = o.numbers ? 18 : 0
    let w: number, h: number
    if (o.size === 'fit' && o.perSheet === 1) {
      w = first.width * 0.36 + o.margin * 2; h = first.height * 0.36 + o.margin * 2 + foot
    } else {
      const [short, long] = SIZES[o.size === 'fit' ? 'a4' : o.size]
      const wide = o.orientation === 'landscape' || (o.orientation === 'auto' && o.perSheet === 1 && first.width > first.height)
      ;[w, h] = wide ? [long, short] : [short, long]
    }
    const page = pdf.addPage([w, h])
    const columns = o.perSheet === 2 && w > h ? 2 : 1, rows = o.perSheet / columns
    const cw = (w - o.margin * 2) / columns, ch = (h - o.margin * 2 - foot) / rows
    images.forEach((image, k) => {
      const { width, height } = image.scaleToFit(cw, ch)
      const box = {
        x: o.margin + (k % columns) * cw + (o.book ? (k ? 0 : cw - width) : (cw - width) / 2),
        y: h - o.margin - (Math.floor(k / columns) + 1) * ch + (ch - height) / 2,
        width, height,
      }
      page.drawImage(image, box)
      if (text?.words[i + k]?.length) drawWords(page, text.words[i + k], box, fonts)
    })
    if (o.numbers) page.drawText(String(i / o.perSheet + 1), { x: o.numberAt === 'left' ? Math.max(12, o.margin) : o.numberAt === 'right' ? w - Math.max(12, o.margin) - 8 : w / 2 - 3, y: 10, size: 10, font, color: rgb(0.3, 0.3, 0.3) })
  }
  return pdf.save()
}

/** Cards at their real size, front and back on one A4 sheet. */
export async function buildIdSheet(jpegs: Uint8Array[], size: IdSize, portrait: boolean) {
  const pdf = await PDFDocument.create(), mm = 72 / 25.4
  const card = ID_SIZES[size], w = (portrait ? card.h : card.w) * mm, h = (portrait ? card.w : card.h) * mm
  const [pw, ph] = SIZES.a4
  for (let i = 0; i < jpegs.length; i += 2) {
    const page = pdf.addPage([pw, ph])
    for (const [k, bytes] of jpegs.slice(i, i + 2).entries())
      page.drawImage(await pdf.embedJpg(bytes), { x: (pw - w) / 2, y: ph - 72 - h - k * (h + 36), width: w, height: h })
  }
  return pdf.save()
}
