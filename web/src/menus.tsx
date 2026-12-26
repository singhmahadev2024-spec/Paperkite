import { useState } from 'react'
import type { Doc, Folder } from './core/library'
import { folderPdf, folderZip } from './folderExport'
import { patchDoc, useStore } from './store'
import { download, NameSheet, Sheet } from './ui'

export function DocMenu({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const { state, change, go } = useStore()
  const [renaming, setRenaming] = useState(false)
  if (renaming) return <NameSheet title="Rename document" initial={doc.name} existing={state.docs.filter(d => d.id !== doc.id).map(d => d.name)} onClose={onClose} onSave={name => change(s => patchDoc(s, doc.id, { name }))} />
  return <Sheet title={doc.name} onClose={onClose}>
    <button onClick={() => { onClose(); go(`doc/${doc.id}`) }}>Open</button>
    <button onClick={() => setRenaming(true)}>Rename</button>
    <label>Move to<select value={doc.folderId ?? ''} onChange={e => { change(s => patchDoc(s, doc.id, { folderId: e.target.value || null })); onClose() }}>
      <option value="">No folder</option>{state.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
    <button onClick={() => { change(s => patchDoc(s, doc.id, { deletedAt: Date.now() })); onClose() }}>Delete</button>
  </Sheet>
}

export function FolderMenu({ folder, onClose }: { folder: Folder; onClose: () => void }) {
  const { state, change, go, busy } = useStore()
  const [view, setView] = useState<'menu' | 'rename' | 'add'>('menu'), [chosen, setChosen] = useState<string[]>([])
  const inside = state.docs.filter(d => d.folderId === folder.id && d.deletedAt === null && d.pages.length)
  const outside = state.docs.filter(d => d.folderId !== folder.id && d.deletedAt === null)
  if (view === 'rename') return <NameSheet title="Rename folder" initial={folder.name} existing={state.folders.filter(f => f.id !== folder.id).map(f => f.name)} onClose={onClose}
    onSave={name => change(s => ({ ...s, folders: s.folders.map(f => f.id === folder.id ? { ...f, name } : f) }))} />
  if (view === 'add') return <Sheet title={`Add to ${folder.name}`} onClose={onClose}>
    {!outside.length && <p>Every document is already here.</p>}
    {outside.map(d => <label className="check" key={d.id}><input type="checkbox" checked={chosen.includes(d.id)} onChange={() => setChosen(chosen.includes(d.id) ? chosen.filter(i => i !== d.id) : [...chosen, d.id])} /> {d.name}</label>)}
    <button className="primary" disabled={!chosen.length} onClick={() => { change(s => chosen.reduce((acc, id) => patchDoc(acc, id, { folderId: folder.id }), s)); onClose() }}>Add {chosen.length} to folder</button>
  </Sheet>
  return <Sheet title={folder.name} onClose={onClose}>
    <button onClick={() => { onClose(); go(`folder/${folder.id}`) }}>Open</button>
    <button onClick={() => setView('add')}>Add documents</button>
    <button onClick={() => setView('rename')}>Rename folder</button>
    <button disabled={!inside.length} onClick={() => busy('Making the PDF', async () => { download(`${folder.name}.pdf`, await folderPdf(inside)); onClose() })}>Export as one PDF</button>
    <button disabled={!inside.length} onClick={() => busy('Making the ZIP', async () => { download(`${folder.name}.zip`, await folderZip(inside), 'application/zip'); onClose() })}>Export as ZIP</button>
    <button onClick={() => { if (confirm(`Delete the folder "${folder.name}"? Its documents are kept.`)) { change(s => ({ ...s, folders: s.folders.filter(f => f.id !== folder.id), docs: s.docs.map(d => d.folderId === folder.id ? { ...d, folderId: null } : d) })); onClose(); go('') } }}>Delete folder</button>
  </Sheet>
}
