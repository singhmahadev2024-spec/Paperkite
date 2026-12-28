import { t } from './i18n'
import { useState } from 'react'
import type { Doc, Folder } from './core/library'
import { folderPdf, folderZip } from './folderExport'
import { uniqueName } from './core/naming'
import { patchDoc, useStore } from './store'
import { download, NameSheet, Sheet } from './ui'

export function DocMenu({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const { state, change, go } = useStore()
  const [renaming, setRenaming] = useState(false), [making, setMaking] = useState(false)
  if (making) return <NewFolderFor docId={doc.id} onClose={onClose} />
  if (renaming) return <NameSheet title={t("Rename document")} initial={doc.name} existing={state.docs.filter(d => d.id !== doc.id).map(d => d.name)} onClose={onClose} onSave={name => change(s => patchDoc(s, doc.id, { name }))} />
  return <Sheet title={doc.name} onClose={onClose}>
    <button onClick={() => { onClose(); go(`doc/${doc.id}`) }}>{t("Open")}</button>
    <button onClick={() => setRenaming(true)}>{t("Rename")}</button>
    <label>{t("Move to")}<select value={doc.folderId ?? ''} onChange={e => { change(s => patchDoc(s, doc.id, { folderId: e.target.value || null })); onClose() }}>
      <option value="">{t("No folder")}</option>{state.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
    <button onClick={() => setMaking(true)}>{t("Move to a new folder")}</button>
    <button onClick={() => { change(s => patchDoc(s, doc.id, { deletedAt: Date.now() })); onClose() }}>{t("Delete")}</button>
  </Sheet>
}

export function NewFolderFor({ docId, onClose }: { docId: string; onClose: () => void }) {
  const { state, change } = useStore()
  const names = state.folders.map(f => f.name)
  return <NameSheet title={t("New folder")} initial={uniqueName(t('New folder'), names)} existing={names} onClose={onClose} onSave={name => change(s => {
    const folder = { id: crypto.randomUUID(), name, created: Date.now() }
    return patchDoc({ ...s, folders: [...s.folders, folder] }, docId, { folderId: folder.id })
  })} />
}

export function FolderMenu({ folder, onClose }: { folder: Folder; onClose: () => void }) {
  const { state, change, go, busy } = useStore()
  const [view, setView] = useState<'menu' | 'rename' | 'add'>('menu'), [chosen, setChosen] = useState<string[]>([])
  const inside = state.docs.filter(d => d.folderId === folder.id && d.deletedAt === null && d.pages.length)
  const outside = state.docs.filter(d => d.folderId !== folder.id && d.deletedAt === null)
  if (view === 'rename') return <NameSheet title={t("Rename folder")} initial={folder.name} existing={state.folders.filter(f => f.id !== folder.id).map(f => f.name)} onClose={onClose}
    onSave={name => change(s => ({ ...s, folders: s.folders.map(f => f.id === folder.id ? { ...f, name } : f) }))} />
  if (view === 'add') return <Sheet title={t("Add to {0}", folder.name)} onClose={onClose}>
    {!outside.length && <p>{t("Every document is already here.")}</p>}
    {outside.map(d => <label className="check" key={d.id}><input type="checkbox" checked={chosen.includes(d.id)} onChange={() => setChosen(chosen.includes(d.id) ? chosen.filter(i => i !== d.id) : [...chosen, d.id])} /> {d.name}</label>)}
    <button className="primary" disabled={!chosen.length} onClick={() => { change(s => chosen.reduce((acc, id) => patchDoc(acc, id, { folderId: folder.id }), s)); onClose() }}>{t("Add {0} to folder", chosen.length)}</button>
  </Sheet>
  return <Sheet title={folder.name} onClose={onClose}>
    <button onClick={() => { onClose(); go(`folder/${folder.id}`) }}>{t("Open")}</button>
    <button onClick={() => setView('add')}>{t("Add documents")}</button>
    <button onClick={() => setView('rename')}>{t("Rename folder")}</button>
    <button disabled={!inside.length} onClick={() => busy(t("Making the PDF"), async () => { download(`${folder.name}.pdf`, await folderPdf(inside)); onClose() })}>{t("Export as one PDF")}</button>
    <button disabled={!inside.length} onClick={() => busy(t("Making the ZIP"), async () => { download(`${folder.name}.zip`, await folderZip(inside), 'application/zip'); onClose() })}>{t("Export as ZIP")}</button>
    <button onClick={() => { if (confirm(t("Delete the folder \"{0}\"? Its documents are kept.", folder.name))) { change(s => ({ ...s, folders: s.folders.filter(f => f.id !== folder.id), docs: s.docs.map(d => d.folderId === folder.id ? { ...d, folderId: null } : d) })); onClose(); go('') } }}>{t("Delete folder")}</button>
    <button onClick={() => { if (confirm(t("Delete the folder \"{0}\" and move its documents to Recently deleted?", folder.name))) { change(s => ({ ...s, folders: s.folders.filter(f => f.id !== folder.id), docs: s.docs.map(d => d.folderId === folder.id ? { ...d, folderId: null, deletedAt: d.deletedAt ?? Date.now() } : d) })); onClose(); go('') } }}>{t("Delete folder and documents")}</button>
  </Sheet>
}
