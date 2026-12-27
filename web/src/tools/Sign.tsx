import { t } from '../i18n'
import { useEffect, useState } from 'react'
import { MarksEditor } from '../MarksEditor'
import { markImage, pngBytes, type Mark } from '../marks'
import { drawPdfPage, openPdf } from '../pdfview'
import { stampAll } from '../pdftools'
import { useStore } from '../store'
import { Done, type Output, type Source } from './shared'

// marks survive a visit to "My signatures" and back
const drafts = new WeakMap<Source, Mark[]>()

export function Sign({ files: [file] }: { files: Source[] }) {
  const { busy } = useStore()
  const [page, setPage] = useState(0), [marks, setMarks] = useState<Mark[]>(() => drafts.get(file) ?? [])
  const [view, setView] = useState<{ url: string; w: number; h: number; page: number } | null>(null)
  const [output, setOutput] = useState<Output | null>(null)
  useEffect(() => {
    if (file.locked) return
    let live = true
    openPdf(file.bytes).then(async pdf => { const c = await drawPdfPage(pdf, page + 1, 1200); await pdf.loadingTask.destroy(); if (live) setView({ url: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height, page }) })
    return () => { live = false }
  }, [file, page])
  if (file.locked) return <p role="alert">{t("This PDF is password protected. Remove the password first.")}</p>
  if (output) return <Done outputs={[output]} summary={t("Added {0} marks to a new copy.", marks.length)} onAgain={() => setOutput(null)} />
  return <>
    <div className="row"><button disabled={!page} onClick={() => setPage(page - 1)}>{t("Previous page")}</button><b>{t("Page {0} of {1}", page + 1, file.pages)}</b><button disabled={page >= file.pages - 1} onClick={() => setPage(page + 1)}>{t("Next page")}</button></div>
    {view?.page === page ? <MarksEditor background={view.url} page={page} size={view} marks={marks} onChange={m => { drafts.set(file, m); setMarks(m) }} /> : <p>{t("Loading page…")}</p>}
    <div className="actions"><button className="primary" disabled={!marks.length} onClick={() => busy(t("Signing the PDF"), async () => {
      const stamps = []
      for (const m of marks) stamps.push({ ...m, png: await pngBytes(await markImage(m)) })
      setOutput({ name: `${file.name} signed`, bytes: await stampAll(file.bytes, stamps), type: 'application/pdf' })
    })}>{t("Save signed PDF")}</button></div>
  </>
}
