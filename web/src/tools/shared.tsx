import { useEffect, useState } from 'react'
import { zipSync } from 'fflate'
import { buildPdf, DEFAULT_PDF } from '../pdf'
import type { Doc } from '../core/library'
import { matches, sortDocs, SORTS, type Sort } from '../core/library'
import { drawPdfPage, isPasswordError, openPdf } from '../pdfview'
import { renderPage, toBlob } from '../render'
import { useStore } from '../store'
import { download, Preview } from '../ui'

export type Source = { name: string; bytes: Uint8Array; locked: boolean; pages: number; password?: string }
export type Output = { name: string; bytes: Uint8Array; type: string }

/** A file passed from one screen to the next (reader menu, document tools). */
export const handoff: { files: Source[] } = { files: [] }

export async function describe(name: string, bytes: Uint8Array): Promise<Source> {
  try {
    const pdf = await openPdf(bytes)
    const pages = pdf.numPages, locked = !!(await pdf.getPermissions())
    await pdf.loadingTask.destroy()
    return { name, bytes, locked, pages }
  } catch (e) {
    if (isPasswordError(e)) return { name, bytes, locked: true, pages: 0 }
    throw e
  }
}

export async function docToSource(doc: Doc) {
  const jpegs: Uint8Array[] = []
  for (const p of doc.pages) jpegs.push(new Uint8Array(await (await toBlob(await renderPage(p, 2000))).arrayBuffer()))
  return describe(doc.name, await buildPdf(jpegs, { ...DEFAULT_PDF, size: 'fit', margin: 0 }))
}

export function Picker({ multiple, initial = [], onPick }: { multiple?: boolean; initial?: Source[]; onPick: (files: Source[]) => void }) {
  const { state, busy } = useStore()
  const [query, setQuery] = useState(''), [sort, setSort] = useState<Sort>('updated-desc')
  const [chosen, setChosen] = useState<Source[]>(initial)
  const docs = sortDocs(state.docs.filter(d => d.deletedAt === null && d.pages.length && matches(d, query)), sort)
  const take = (files: Source[]) => multiple ? setChosen(c => [...c, ...files]) : onPick(files)
  return <>
    <label className="button primary">Choose from this device<input type="file" accept="application/pdf,.pdf" multiple={multiple} hidden onChange={e => {
      const files = [...(e.target.files ?? [])]; e.target.value = ''
      if (files.length) busy('Opening the PDF', async () => take(await Promise.all(files.map(async f => describe(f.name.replace(/\.pdf$/i, ''), new Uint8Array(await f.arrayBuffer()))))))
    }} /></label>
    {chosen.length > 0 && <><h2>Chosen, in order</h2><ol>{chosen.map((f, i) => <li key={i} className="row"><span>{f.name} ({f.locked && !f.pages ? 'locked' : `${f.pages} pages`})</span>
      <button disabled={!i} aria-label={`Move ${f.name} up`} onClick={() => setChosen(c => { const n = [...c]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n })}>↑</button>
      <button disabled={i === chosen.length - 1} aria-label={`Move ${f.name} down`} onClick={() => setChosen(c => { const n = [...c]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n })}>↓</button>
      <button onClick={() => setChosen(c => c.filter((_, k) => k !== i))}>Remove</button></li>)}</ol>
      <button className="primary" onClick={() => onPick(chosen)}>Continue with {chosen.length}</button></>}
    <h2>Your documents</h2>
    <div className="row"><input type="search" aria-label="Search documents" placeholder="Search documents" value={query} onChange={e => setQuery(e.target.value)} />
      <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value as Sort)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
    {!docs.length && <p className="empty">No scanned documents to show.</p>}
    <ul className="grid">{docs.map(d => <li key={d.id}><button className="tile" aria-label={`Use ${d.name}`} onClick={() => busy('Preparing the document', async () => take([await docToSource(d)]))}><Preview page={d.pages[0]} size={240} alt="" /></button><small>{d.name}</small></li>)}</ul>
  </>
}

export function Thumb({ bytes, password, page = 1, size = 300 }: { bytes: Uint8Array; password?: string; page?: number; size?: number }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let live = true
    openPdf(bytes, password).then(async pdf => { const c = await drawPdfPage(pdf, page, size); await pdf.loadingTask.destroy(); if (live) setUrl(c.toDataURL('image/jpeg', 0.85)) }).catch(() => {})
    return () => { live = false }
  }, [bytes, password, page, size])
  return url ? <img src={url} alt={`Preview of page ${page}`} /> : <span className="shimmer" />
}

export function Done({ outputs, summary, password, onAgain }: { outputs: Output[]; summary: string; password?: string; onAgain: () => void }) {
  const { go } = useStore()
  const [names, setNames] = useState(outputs.map(o => o.name))
  const fileName = (i: number) => `${names[i].trim() || outputs[i].name}.${outputs[i].type.split('/')[1].replace('jpeg', 'jpg')}`
  const files = () => outputs.map((o, i) => new File([o.bytes as BlobPart], fileName(i), { type: o.type }))
  const share = async (list: File[]) => {
    if (navigator.canShare?.({ files: list })) await navigator.share({ files: list }).catch(() => {})
    else list.forEach(f => download(f.name, f))
  }
  return <>
    <h2>Done</h2><p>{summary} Your original is unchanged.</p>
    <ul className="list">{outputs.map((o, i) => <li key={i} className="row">
      {o.type === 'application/pdf' && i < 6 && <button className="result" aria-label={`Open ${names[i]}`} onClick={async () => { handoff.files = [{ ...await describe(names[i], o.bytes), password }]; go('tool/reader') }}><Thumb bytes={o.bytes} password={password} size={160} /></button>}
      <input aria-label={`File name ${i + 1}`} value={names[i]} onChange={e => setNames(names.map((n, k) => k === i ? e.target.value : n))} />
      <button onClick={() => download(fileName(i), o.bytes, o.type)}>Save</button><button onClick={() => share([files()[i]])}>Share</button></li>)}</ul>
    <div className="actions">
      {outputs.length > 1 && <><button className="primary" onClick={() => download('paperkite.zip', zipSync(Object.fromEntries(outputs.map((o, i) => [`${String(i + 1).padStart(3, '0')} ${fileName(i)}`, o.bytes])), { level: 0 }), 'application/zip')}>Save all as ZIP</button>
        <button onClick={() => share(files())}>Share all</button></>}
      <button onClick={onAgain}>Change options</button>
    </div>
  </>
}
