import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = worker

export type PdfView = Awaited<ReturnType<typeof openPdf>>

export async function openPdf(bytes: Uint8Array, password?: string) {
  const base = new URL('pdfjs/', document.baseURI).href
  // pdf.js takes ownership of the buffer, so hand it a copy
  return pdfjs.getDocument({ data: bytes.slice(), password, cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/` }).promise
}

export const isPasswordError = (e: unknown) => (e as Error)?.name === 'PasswordException'

/** Page number is 1-based. The result's longest side is maxSide pixels. */
export async function drawPdfPage(pdf: PdfView, n: number, maxSide: number) {
  const page = await pdf.getPage(n), one = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: maxSide / Math.max(one.width, one.height) })
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) })
  await page.render({ canvas, viewport, background: 'white' }).promise
  return canvas
}
