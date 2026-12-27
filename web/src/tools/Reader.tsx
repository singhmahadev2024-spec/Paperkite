import { t } from '../i18n'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { drawPdfPage, isPasswordError, openPdf, type PdfView } from '../pdfview'
import { unlock } from '../pdftools'
import { useStore } from '../store'
import { download } from '../ui'
import { describe, handoff, type Source } from './shared'
import { PDF_TOOLS } from './Tools'

function PageImage({ pdf, n, size }: { pdf: PdfView; n: number; size: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState(''), [seen, setSeen] = useState(false)
  useEffect(() => {
    // render only pages near the screen
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setSeen(true) }, { rootMargin: '600px' })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [])
  useEffect(() => { if (seen) drawPdfPage(pdf, n, size).then(c => setUrl(c.toDataURL('image/jpeg', 0.9))).catch(() => {}) }, [pdf, n, size, seen])
  return <div ref={ref} className="pdfpage">{url ? <img src={url} alt={t("Page {0}", n)} /> : <span className="shimmer" />}</div>
}

export function Reader({ files: [file] }: { files: Source[] }) {
  const { go, busy } = useStore()
  const [pdf, setPdf] = useState<PdfView | null>(null), [password, setPassword] = useState(file.password), [typed, setTyped] = useState('')
  const [error, setError] = useState(''), [page, setPage] = useState(1)
  const [continuous, setContinuous] = useState(false), [zoom, setZoom] = useState(1), [grid, setGrid] = useState(false)
  useEffect(() => {
    let made: PdfView | null = null, live = true
    openPdf(file.bytes, password).then(d => { made = d; if (live) { setPdf(d); setError('') } })
      .catch(e => setError(isPasswordError(e) ? (password ? t("Wrong password. Try again.") : t("This PDF needs a password.")) : t("Could not open this PDF. The file may be damaged.")))
    return () => { live = false; made?.loadingTask.destroy() }
  }, [file, password])
  if (!pdf) return <>{error && <p role="alert">{error}</p>}
    {error.includes('assword') && <form onSubmit={(e: FormEvent) => { e.preventDefault(); setPassword(typed) }}><label>{t("Password")}<input type="password" value={typed} onChange={e => setTyped(e.target.value)} /></label><button className="primary">{t("Unlock")}</button></form>}</>
  const sendTo = (id: string) => busy(t("Opening the tool"), async () => {
    // other tools work on unlocked files, except Password which removes the lock itself
    handoff.files = [password && id !== 'password' ? await describe(file.name, await unlock(file.bytes, password)) : file]
    go(`tool/${id}`)
  })
  const share = async () => {
    const f = new File([file.bytes as BlobPart], `${file.name}.pdf`, { type: 'application/pdf' })
    if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }).catch(() => {}); else download(f.name, f)
  }
  return <>
    <h2>{file.name}</h2>
    <div className="row">
      <b>{continuous ? t("{0} pages", pdf.numPages) : t("Page {0} of {1}", page, pdf.numPages)}</b>
      <button aria-pressed={continuous} onClick={() => setContinuous(!continuous)}>{t("Continuous")}</button>
      <button aria-pressed={grid} onClick={() => setGrid(!grid)}>{t("Pages")}</button>
      <button disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>{t("Zoom out")}</button><button disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>{t("Zoom in")}</button>
      <button onClick={share}>{t("Share")}</button>
      <select aria-label={t("Do more with this file")} value="" onChange={e => sendTo(e.target.value)}><option value="" disabled>{t("More…")}</option>{PDF_TOOLS.slice(1).map(([id, l]) => <option key={id} value={id}>{t(l)}</option>)}</select>
    </div>
    {grid ? <div className="grid">{Array.from({ length: pdf.numPages }, (_, i) => <button key={i} className="tile" onClick={() => { setPage(i + 1); setContinuous(false); setGrid(false) }}><PageImage pdf={pdf} n={i + 1} size={220} /></button>)}</div>
      : <div className="reader"><div style={{ width: `${zoom * 100}%` }}>{continuous ? Array.from({ length: pdf.numPages }, (_, i) => <PageImage key={`${i}-${zoom}`} pdf={pdf} n={i + 1} size={900 * zoom} />) : <PageImage key={`${page}-${zoom}`} pdf={pdf} n={page} size={1200 * zoom} />}</div></div>}
    {!continuous && !grid && <div className="row"><button disabled={page === 1} onClick={() => setPage(page - 1)}>{t("Previous page")}</button><button disabled={page === pdf.numPages} onClick={() => setPage(page + 1)}>{t("Next page")}</button></div>}
  </>
}
