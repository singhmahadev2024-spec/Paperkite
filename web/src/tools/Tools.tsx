import { t } from '../i18n'
import { useState } from 'react'
import { newDoc, useStore } from '../store'
import { goBack, ImportButton } from '../ui'
import { handoff, Picker, type Source } from './shared'
import { Compress, Merge, Password, Split, ToImages, Watermark } from './forms'
import { Reader } from './Reader'
import { Sign } from './Sign'

export const PDF_TOOLS = [
  ['reader', 'Read PDF'], ['merge', 'Merge'], ['split', 'Split'], ['compress', 'Compress'],
  ['password', 'Password'], ['watermark', 'Watermark'], ['images', 'PDF to images'], ['sign', 'Sign'],
] as const
export type ToolId = (typeof PDF_TOOLS)[number][0]
const VIEWS = { reader: Reader, merge: Merge, split: Split, compress: Compress, password: Password, watermark: Watermark, images: ToImages, sign: Sign }

export function Tools() {
  const { state, change, go } = useStore()
  return <>
    <header><h1>{t("Tools")}</h1></header>
    <h2>{t("Scan")}</h2>
    <div className="tools">{([['document', 'Scan a document'], ['id', 'Scan ID card'], ['book', 'Scan book']] as const).map(([mode, label]) => <button key={mode} onClick={() => go(`scan///${mode}`)}>{t(label)}</button>)}</div>
    <ImportButton label={t("Images to PDF")} onPages={pages => { const d = newDoc(state, pages, null); change(s => ({ ...s, docs: [...s.docs, d] })); go(`doc/${d.id}`) }} />
    <h2>{t("PDF")}</h2>
    <div className="tools">{PDF_TOOLS.map(([id, label]) => <button key={id} onClick={() => { handoff.files = []; go(`tool/${id}`) }}>{t(label)}</button>)}</div>
    <h2>{t("Utilities")}</h2>
    <div className="tools"><button onClick={() => go('qr')}>{t("QR & barcode")}</button><button onClick={() => go('totext')}>{t("Image to text")}</button><button onClick={() => go('signatures')}>{t("My signatures")}</button></div>
  </>
}

export function ImageToText() {
  const { state, change, go } = useStore()
  const docs = state.docs.filter(d => d.deletedAt === null && d.pages.length)
  return <>
    <header><h1>{t("Image to text")}</h1><button onClick={() => goBack(go, 'tools')}>{t("Back")}</button></header>
    <ImportButton label={t("Pick photos")} className="primary" onPages={pages => { const d = newDoc(state, pages, null); change(s => ({ ...s, docs: [...s.docs, d] })); go(`text/${d.id}/${pages[0].id}`) }} />
    <h2>{t("Or choose a scan")}</h2>
    {!docs.length && <p className="empty">{t("No scans yet.")}</p>}
    <ul className="list">{docs.map(d => <li key={d.id}><button onClick={() => go(`text/${d.id}/${d.pages[0].id}`)}><b>{d.name}</b></button></li>)}</ul>
  </>
}

export function Tool({ id }: { id: string }) {
  const { go } = useStore()
  const [files, setFiles] = useState<Source[]>(() => handoff.files)
  const [merging, setMerging] = useState(() => handoff.files.length > 1)
  const known = PDF_TOOLS.find(t => t[0] === id)
  if (!known) return <p className="empty">{t("No such tool.")}{" "}<button onClick={() => go('tools')}>{t("See all tools")}</button></p>
  const View = VIEWS[known[0]]
  return <>
    <header><h1>{t(known[1])}</h1><button onClick={() => goBack(go, 'tools')}>{t("Back")}</button></header>
    {files.length && (id !== 'merge' || merging) ? <><button onClick={() => { handoff.files = []; setFiles([]); setMerging(false) }}>{t("Choose another file")}</button><View files={files} /></>
      : <Picker multiple={id === 'merge'} initial={id === 'merge' ? files : []} onPick={f => { handoff.files = f; setFiles(f); setMerging(true) }} />}
  </>
}
