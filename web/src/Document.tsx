import { useState } from 'react'
import { docText, suggestTitle } from './core/search'
import { move, splitPages } from './core/library'
import { newDoc, patchDoc, useStore } from './store'
import { ExportSheet } from './ExportSheet'
import { PDF_TOOLS } from './tools/Tools'
import { docToSource, handoff } from './tools/shared'
import { ImportButton, NameSheet, Preview, Sheet } from './ui'

export function Document({ id }: { id: string }) {
  const { state, change, go, busy } = useStore()
  const [sheet, setSheet] = useState<'name' | 'export' | 'tags' | 'split' | null>(null)
  const [drag, setDrag] = useState<number | null>(null), [tag, setTag] = useState('')
  const [cuts, setCuts] = useState<number[]>([]), [keep, setKeep] = useState(true)
  const doc = state.docs.find(d => d.id === id && d.deletedAt === null)
  if (!doc) return <p className="empty">This document is gone. <button onClick={() => go('')}>Go home</button></p>
  const reorder = (from: number, to: number) => { if (to >= 0 && to < doc.pages.length) change(s => patchDoc(s, id, { pages: move(doc.pages, from, to) })) }
  const toggleTag = (t: string) => change(s => patchDoc(s, id, { tags: doc.tags.includes(t) ? doc.tags.filter(x => x !== t) : [...doc.tags, t] }))
  const split = () => {
    change(s => {
      let next = s
      for (const pages of splitPages(doc.pages, cuts)) {
        const part = { ...newDoc(next, pages.map(p => ({ ...p, id: crypto.randomUUID() })), doc.folderId), tags: doc.tags }
        next = { ...next, docs: [...next.docs, part] }
      }
      return keep ? next : patchDoc(next, id, { deletedAt: Date.now() })
    })
    go('')
  }
  return <>
    <header><h1>{doc.name}</h1><button onClick={() => go('')}>Back</button></header>
    <div className="actions">
      <button className="primary" disabled={!doc.pages.length} onClick={() => setSheet('export')}>Export PDF</button>
      <button onClick={() => go(`scan/${id}`)}>Scan pages</button>
      <ImportButton label="Add pages" onPages={pages => change(s => ({ ...s, docs: s.docs.map(d => d.id === id ? { ...d, pages: [...d.pages, ...pages], updated: Date.now() } : d) }))} />
      <button onClick={() => setSheet('name')}>Rename</button>
      <button onClick={() => setSheet('tags')}>Edit tags</button>
      <button disabled={doc.pages.length < 2} onClick={() => { setCuts([]); setSheet('split') }}>Split</button>
      <button onClick={() => { change(s => patchDoc(s, id, { deletedAt: Date.now() })); go('') }}>Delete</button>
    </div>
    {doc.pages.length > 0 && <details><summary>PDF tools</summary><div className="chips">{PDF_TOOLS.map(([tool, label]) => <button key={tool} onClick={() => busy('Preparing the document', async () => { handoff.files = [await docToSource(doc)]; go(`tool/${tool}`) })}>{label}</button>)}</div></details>}
    <label>Folder<select value={doc.folderId ?? ''} onChange={e => change(s => patchDoc(s, id, { folderId: e.target.value || null }))}>
      <option value="">No folder</option>{state.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
    {doc.tags.length > 0 && <p>{doc.tags.map(t => `#${t}`).join(' ')}</p>}
    <ol className="grid">{doc.pages.map((p, i) => <li key={p.id} draggable onDragStart={() => setDrag(i)} onDragOver={e => e.preventDefault()} onDrop={() => { if (drag !== null) reorder(drag, i); setDrag(null) }}>
      <button className="tile" onClick={() => go(`page/${id}/${p.id}`)}><Preview page={p} size={320} alt={`Page ${i + 1}`} /></button>
      <span>{i + 1}{p.needsReview && ' · Check crop'}</span>
      <span><button aria-label={`Move page ${i + 1} earlier`} disabled={!i} onClick={() => reorder(i, i - 1)}>←</button>
        <button aria-label={`Move page ${i + 1} later`} disabled={i === doc.pages.length - 1} onClick={() => reorder(i, i + 1)}>→</button></span>
    </li>)}</ol>
    {sheet === 'name' && <NameSheet title="Rename document" initial={doc.name} hint={suggestTitle(docText(doc))} existing={state.docs.filter(d => d.id !== id).map(d => d.name)} onClose={() => setSheet(null)} onSave={name => change(s => patchDoc(s, id, { name }))} />}
    {sheet === 'export' && <ExportSheet name={doc.name} pages={doc.pages} idCard={doc.idCard} book={doc.book} onClose={() => setSheet(null)} />}
    {sheet === 'tags' && <Sheet title="Tags" onClose={() => setSheet(null)}>
      {state.settings.tags.map(t => <label className="check" key={t}><input type="checkbox" checked={doc.tags.includes(t)} onChange={() => toggleTag(t)} /> {t}</label>)}
      <form onSubmit={e => {
        e.preventDefault()
        const t = tag.trim()
        if (!t) return
        const known = state.settings.tags.find(x => x.toLowerCase() === t.toLowerCase()) ?? t
        change(s => patchDoc({ ...s, settings: { ...s.settings, tags: [...new Set([...s.settings.tags, known])] } }, id, { tags: [...new Set([...doc.tags, known])] }))
        setTag('')
      }}><label>New tag<input value={tag} onChange={e => setTag(e.target.value)} /></label><button>Add tag</button></form>
    </Sheet>}
    {sheet === 'split' && <Sheet title="Split into documents" onClose={() => setSheet(null)}>
      {doc.pages.slice(1).map((p, i) => <label className="check" key={p.id}><input type="checkbox" checked={cuts.includes(i + 1)} onChange={() => setCuts(cuts.includes(i + 1) ? cuts.filter(c => c !== i + 1) : [...cuts, i + 1])} /> Cut between page {i + 1} and {i + 2}</label>)}
      <label className="check"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} /> Keep the original</label>
      <button className="primary" disabled={!cuts.length} onClick={split}>Split into {cuts.length + 1} documents</button>
    </Sheet>}
  </>
}
