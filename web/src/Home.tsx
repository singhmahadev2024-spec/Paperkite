import { useState } from 'react'
import { sortDocs, SORTS, type Doc, type Sort } from './core/library'
import { uniqueName } from './core/naming'
import { newDoc, patchDoc, useStore } from './store'
import { ExportSheet } from './ExportSheet'
import { dailyTip, favourites } from './core/favourites'
import { Kit } from './Kit'
import { SearchResults } from './SearchResults'
import { ImportButton, NameSheet, Preview } from './ui'

export function Home({ folderId }: { folderId: string | null }) {
  const { state, change, go } = useStore()
  const [query, setQuery] = useState(''), [sort, setSort] = useState<Sort>('updated-desc')
  const [tags, setTags] = useState<string[]>([]), [tagMode, setTagMode] = useState<'any' | 'all' | 'untagged'>('any')
  const [picked, setPicked] = useState<string[] | null>(null), [merging, setMerging] = useState(false)
  const [naming, setNaming] = useState<'new' | 'rename' | null>(null)
  const folder = state.folders.find(f => f.id === folderId)
  const docs = sortDocs(state.docs.filter(d => d.deletedAt === null && (!folder || d.folderId === folder.id) &&
    (tagMode === 'untagged' ? !d.tags.length : !tags.length || (tagMode === 'all' ? tags.every(t => d.tags.includes(t)) : tags.some(t => d.tags.includes(t))))), sort)
  const names = state.folders.map(f => f.name)
  const selected = (picked ?? []).map(id => state.docs.find(d => d.id === id)!).filter(Boolean)
  const open = (d: Doc) => picked ? setPicked(picked.includes(d.id) ? picked.filter(i => i !== d.id) : [...picked, d.id]) : go(`doc/${d.id}`)

  return <>
    <header><h1>{folder ? folder.name : 'Your desk'}</h1>{folder && <button onClick={() => go('')}>Back</button>}</header>
    <input type="search" aria-label="Search names and page text" placeholder="Search names and page text" value={query} onChange={e => setQuery(e.target.value)} />
    {!query && state.recent.length > 0 && <details><summary>Recent searches</summary><div className="chips">{state.recent.map(r => <button key={r} onClick={() => setQuery(r)}>{r}</button>)}<button onClick={() => change(s => ({ ...s, recent: [] }))}>Clear searches</button></div></details>}
    {query.trim() ? <SearchResults docs={docs} query={query} onQuery={setQuery} /> : <>
    <div className="actions">
      <button className="primary" onClick={() => go('scan')}>{state.draft?.pages.length ? `Resume scan (${state.draft.pages.length})` : 'Scan'}</button>
      <ImportButton label="Import images" onPages={pages => { const d = newDoc(state, pages, folderId); change(s => ({ ...s, docs: [...s.docs, d] })); go(`doc/${d.id}`) }} />
      {folder ? <>
        <button onClick={() => setNaming('rename')}>Rename folder</button>
        <button onClick={() => { if (confirm(`Delete the folder "${folder.name}"? Its documents are kept.`)) { change(s => ({ ...s, folders: s.folders.filter(f => f.id !== folder.id), docs: s.docs.map(d => d.folderId === folder.id ? { ...d, folderId: null } : d) })); go('') } }}>Delete folder</button>
      </> : <button onClick={() => setNaming('new')}>New folder</button>}
    </div>
    {!folder && <>
      <h2 className="small">Favourite tools</h2>
      <div className="chips" aria-label="Favourite tools">{favourites(state.settings.uses).map(([route, label]) => <button key={route} onClick={() => go(route)}>{label}</button>)}</div>
      {state.settings.tips && <p className="tip">{state.settings.kit && <Kit size={36} />}<span>{dailyTip(Date.now())}</span></p>}
    </>}
    {!folder && state.folders.length > 0 && <h2 className="small">Folders</h2>}
    {!folder && state.folders.length > 0 && <div className="chips" aria-label="Folders">
      {state.folders.map(f => <button key={f.id} onClick={() => go(`folder/${f.id}`)}>{f.name} ({state.docs.filter(d => d.folderId === f.id && d.deletedAt === null).length})</button>)}</div>}
    {state.settings.tags.length > 0 && <div className="chips" aria-label="Filter by tag">
      {state.settings.tags.map(t => <button key={t} aria-pressed={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t])}>#{t}</button>)}
      <select aria-label="Tag match" value={tagMode} onChange={e => setTagMode(e.target.value as typeof tagMode)}><option value="any">Any tag</option><option value="all">All tags</option><option value="untagged">Untagged</option></select></div>}
    <div className="row">
      <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value as Sort)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <button onClick={() => setPicked(picked ? null : [])}>{picked ? 'Cancel selection' : 'Select'}</button>
      {picked && <button className="primary" disabled={!selected.length} onClick={() => setMerging(true)}>Merge {selected.length} to PDF</button>}
      {picked && <button disabled={!selected.length} onClick={() => { change(s => selected.reduce((acc, d) => patchDoc(acc, d.id, { deletedAt: Date.now() }), s)); setPicked(null) }}>Delete selected</button>}
    </div>
    {!folder && docs.length > 0 && <h2 className="small">Documents</h2>}
    {!docs.length && <p className="empty">{state.settings.kit && <Kit size={72} />}<br />{tags.length || tagMode === 'untagged' ? 'Nothing matches. Try fewer words or tags.' : 'No documents yet. Import images to make your first one.'}</p>}
    <ul className="list">{docs.map(d => <li key={d.id}><button aria-pressed={picked ? picked.includes(d.id) : undefined} onClick={() => open(d)}>
      <span className="thumb">{d.pages[0] && <Preview page={d.pages[0]} size={160} alt="" />}</span>
      <span><b>{d.name}</b><small>{d.pages.length} {d.pages.length === 1 ? 'page' : 'pages'} · {new Date(d.updated).toLocaleDateString()}{d.pages.some(p => p.needsReview) && ' · Check crop'}</small></span>
    </button></li>)}</ul>
    </>}
    {naming && <NameSheet title={naming === 'new' ? 'New folder' : 'Rename folder'} initial={naming === 'new' ? uniqueName('New folder', names) : folder!.name}
      existing={names.filter(n => naming === 'new' || n !== folder!.name)} onClose={() => setNaming(null)}
      onSave={name => change(s => naming === 'new' ? { ...s, folders: [...s.folders, { id: crypto.randomUUID(), name, created: Date.now() }] } : { ...s, folders: s.folders.map(f => f.id === folder!.id ? { ...f, name } : f) })} />}
    {merging && <ExportSheet name="Merged" pages={selected.flatMap(d => d.pages)} onClose={() => setMerging(false)} />}
  </>
}
