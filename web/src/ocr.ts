import { createWorker, type Worker } from 'tesseract.js'
import type { Page } from './core/library'
import { textKey, type PageText, type Word } from './core/search'
import { renderPage } from './render'

let current: { langs: string; worker: Promise<Worker> } | null = null

function engine(langs: string) {
  if (current?.langs === langs) return current.worker
  current?.worker.then(w => w.terminate()).catch(() => {})
  const base = new URL('ocr/', document.baseURI).href
  const worker = createWorker(langs.split('+'), 1, { workerPath: `${base}worker.min.js`, corePath: `${base}core`, langPath: `${base}lang`, workerBlobURL: false })
  current = { langs, worker }
  worker.catch(() => { current = null })
  return worker
}

export async function readPage(page: Page, langs: string): Promise<PageText> {
  const image = await renderPage({ ...page, filter: 'auto', marks: [] }, 2000)
  const worker = await engine(langs)
  const { data } = await worker.recognize(image, {}, { blocks: true })
  const words: Word[] = []
  let line = 0
  for (const block of data.blocks ?? []) for (const para of block.paragraphs) for (const l of para.lines) {
    for (const w of l.words) words.push({ t: w.text, line, x: w.bbox.x0 / image.width, y: w.bbox.y0 / image.height, w: (w.bbox.x1 - w.bbox.x0) / image.width, h: (w.bbox.y1 - w.bbox.y0) / image.height })
    line++
  }
  return { key: textKey(page, langs), words }
}
