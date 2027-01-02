import { t } from './i18n'
import { useEffect, useRef, useState } from 'react'
import { zipSync } from 'fflate'
import { textKey, type Word } from './core/search'
import { readPage } from './ocr'
import { protect } from './pdftools'
import { scriptOf } from './core/languages'
import type { Doc, Page } from './core/library'
import { buildIdSheet, buildPdf, DEFAULT_PDF, type PdfOptions, type TextLayer } from './pdf'
import { renderPage, toBlob } from './render'
import { useStore } from './store'
import { download, Sheet } from './ui'
import { drawPdfPage, openPdf } from './pdfview'

const STOPPED = new Error('stopped')

export function ExportSheet({ name, pages, idCard, book, onClose }: { name: string; pages: Page[]; idCard?: Doc['idCard']; book?: boolean; onClose: () => void }) {
  const { busy, state } = useStore()
  const [searchable, setSearchable] = useState(true)
  const [o, setO] = useState<PdfOptions>({ ...DEFAULT_PDF, book })
  const [password, setPassword] = useState(''), [again, setAgain] = useState(''), [realSize, setRealSize] = useState(!!idCard)
  const set = (patch: Partial<PdfOptions>) => setO({ ...o, ...patch })
  const problem = !password ? '' : password.length < 4 ? t("Use at least 4 characters.") : password !== again ? t("The passwords do not match.") : ''
  const [done, setDone] = useState<{ n: number; of: number } | null>(null)
  const stopped = useRef(false)
  useEffect(() => { stopped.current = false; return () => { stopped.current = true } }, [])
  /** Between pages: note how far we are, and give up if asked to. */
  const at = (n: number, of: number) => { if (stopped.current) throw STOPPED; setDone({ n, of }) }
  const job = (label: string, work: () => Promise<void>) => busy(label, async () => {
    stopped.current = false
    try { await work() } catch (e) { if (e !== STOPPED) throw e } finally { setDone(null) }
  })
  const images = async (list: Page[], size: number) => {
    const out: Uint8Array[] = []
    for (const [i, p] of list.entries()) {
      at(i + 1, list.length)
      out.push(new Uint8Array(await (await toBlob(await renderPage(p, size))).arrayBuffer()))
    }
    at(list.length, list.length)
    return out
  }
  const layout = (jpegs: Uint8Array[], text?: TextLayer) => idCard && realSize ? buildIdSheet(jpegs, idCard.size, idCard.portrait) : buildPdf(jpegs, o, text)
  const [sheets, setSheets] = useState<{ urls: string[]; total: number; of: string } | null>(null)
  // a preview made with other settings is out of date
  const settings = JSON.stringify([o, realSize])
  const preview = () => job(t("Making the preview"), async () => {
    const pdf = await openPdf(await layout(await images(pages.slice(0, 8), 800)))
    const urls: string[] = []
    for (let n = 1; n <= Math.min(4, pdf.numPages); n++) urls.push((await drawPdfPage(pdf, n, 500)).toDataURL('image/jpeg', 0.8))
    const perSheet = idCard && realSize ? 2 : o.book ? 2 : o.perSheet
    setSheets({ urls, total: Math.ceil(pages.length / perSheet), of: settings })
    await pdf.loadingTask.destroy()
  })
  const save = (share: boolean) => job(t("Making the PDF"), async () => {
    const jpegs = await images(pages, 2000)
    let text: TextLayer | undefined
    if (searchable && !(idCard && realSize)) {
      const langs = state.settings.ocr, words: Word[][] = []
      for (const [i, p] of pages.entries()) {
        at(i + 1, pages.length)
        words.push((p.text?.key === textKey(p, langs) ? p.text : await readPage(p, langs)).words)
      }
      const fonts: TextLayer['fonts'] = {}
      for (const script of new Set(words.flat().map(w => scriptOf(w.t))))
        if (script) fonts[script] = new Uint8Array(await (await fetch(new URL(`ocr/${script}.ttf`, document.baseURI))).arrayBuffer())
      text = { words, fonts }
    }
    const plain = await layout(jpegs, text)
    const bytes = password ? await protect(plain, password, false) : plain
    at(pages.length, pages.length)
    const file = new File([bytes as BlobPart], `${name}.pdf`, { type: 'application/pdf' })
    if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {})
    else download(file.name, bytes)
    onClose()
  })
  const zip = () => job(t("Making the ZIP"), async () => {
    const files: Record<string, Uint8Array> = {}
    for (const [i, bytes] of (await images(pages, 2480)).entries()) files[`page-${String(i + 1).padStart(3, '0')}.jpg`] = bytes
    download(`${name}.zip`, zipSync(files, { level: 0 }), 'application/zip')
    onClose()
  })
  const shareImages = () => job(t("Saving the image"), async () => {
    const files = (await images(pages, 2480)).map((bytes, i) => new File([bytes as BlobPart], `${name} ${i + 1}.jpg`, { type: 'image/jpeg' }))
    if (navigator.canShare?.({ files })) await navigator.share({ files }).catch(() => {})
    else for (const file of files) download(file.name, file)
    onClose()
  })
  return <Sheet title={t("Export PDF")} onClose={onClose}>
    {idCard && <label className="check"><input type="checkbox" checked={realSize} onChange={e => setRealSize(e.target.checked)} />{" "}{t("Front and back on one A4 sheet at real size")}</label>}
    {!(idCard && realSize) && <>
    <label className="check"><input type="checkbox" checked={!!o.book} onChange={e => set({ book: e.target.checked })} />{" "}{t("Book layout: facing pages side by side")}</label>
    <label>{t("Page size")}<select value={o.size} onChange={e => set({ size: e.target.value as PdfOptions['size'] })}>
      <option value="a4">A4</option><option value="letter">{t("Letter")}</option><option value="legal">{t("Legal")}</option><option value="a3">A3</option><option value="a5">A5</option><option value="b4">B4</option><option value="b5">B5</option><option value="tabloid">{t("Tabloid")}</option><option value="executive">{t("Executive")}</option><option value="fit">{t("Fit to page image")}</option></select></label>
    {!o.book && <label>{t("Orientation")}<select value={o.orientation} onChange={e => set({ orientation: e.target.value as PdfOptions['orientation'] })}>
      <option value="auto">{t("Automatic")}</option><option value="portrait">{t("Portrait")}</option><option value="landscape">{t("Landscape")}</option></select></label>}
    {!o.book && <label>{t("Pages per sheet")}<select value={o.perSheet} onChange={e => set({ perSheet: Number(e.target.value) as 1 | 2 })}>
      <option value={1}>{t("One")}</option><option value={2}>{t("Two")}</option></select></label>}
    <label>{t("Margin: {0} pt", o.margin)}<input type="range" min={0} max={72} value={o.margin} onChange={e => set({ margin: Number(e.target.value) })} /></label>
    <label className="check"><input type="checkbox" checked={o.numbers} onChange={e => set({ numbers: e.target.checked })} />{" "}{t("Page numbers")}</label>
    {o.numbers && <label>{t("Number position")}<select value={o.numberAt ?? 'center'} onChange={e => set({ numberAt: e.target.value as PdfOptions['numberAt'] })}>
      <option value="left">{t("Bottom left")}</option><option value="center">{t("Bottom centre")}</option><option value="right">{t("Bottom right")}</option></select></label>}
    <label className="check"><input type="checkbox" checked={searchable} onChange={e => setSearchable(e.target.checked)} />{" "}{t("Searchable text (you can find and copy words)")}</label>
    </>}
    <label>{t("Open password (optional)")}<input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
    {password && <label>{t("Type the password again")}<input type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></label>}
    {problem && <p role="status">{problem}</p>}
    <button onClick={preview}>{t("Preview sheets")}</button>
    {sheets?.of === settings && <>
      <div className="shelf sheets">{sheets.urls.map((u, i) => <img key={i} src={u} alt={t("Sheet {0}", i + 1)} />)}</div>
      <p role="status">{t("{0} sheets in all", sheets.total)}</p></>}
    {done ? <>
      <p role="status">{t("Page {0} of {1}", done.n, done.of)}</p>
      <progress max={done.of} value={done.n} aria-label={t("Page {0} of {1}", done.n, done.of)} />
      <button onClick={() => { stopped.current = true }}>{t("Cancel")}</button></> :
    <div className="row"><button onClick={zip}>{t("Save images ZIP")}</button><button onClick={shareImages}>{t("Share page images")}</button><button className="primary" disabled={!!problem} onClick={() => save(false)}>{t("Save PDF")}</button><button disabled={!!problem} onClick={() => save(true)}>{t("Share PDF")}</button></div>}
  </Sheet>
}
