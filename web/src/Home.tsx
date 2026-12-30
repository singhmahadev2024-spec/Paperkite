import { t } from './i18n'
import { useState } from 'react'
import { classify, docText, KINDS, type Kind } from './core/search'
import { sortDocs, SORTS, type Doc, type Sort } from './core/library'
import { uniqueName } from './core/naming'
import { newDoc, patchDoc, useStore } from './store'
import { ExportSheet } from './ExportSheet'
import { DocMenu, FolderMenu } from './menus'
import { dailyTip, favourites } from './core/favourites'
import { Kit } from './Kit'
import { SearchResults } from './SearchResults'
import { ImportButton, NameSheet, Preview } from './ui'

const today = () => Math.floor(Date.now() / 864e5)

export function Home({ folderId }: { folderId: string | null }) {
  const { state, change, go } = useStore()
  const [query, setQuery] = useState(''), [sort, setSort] = useState<Sort>('updated-desc')
  const [tags, setTags] = useState<string[]>([]), [tagMode, setTagMode] = useState<'any' | 'all' | 'untagged'>('any')
  const [picked, setPicked] = useState<string[] | null>(null), [merging, setMerging] = useState(false)
  const [kind, setKind] = useState<Kind | null>(null)
  const [naming, setNaming] = useState(false), [menu, setMenu] = useState<string | null>(null)
  const folder = state.folders.find(f => f.id === folderId)
  const docs = sortDocs(state.docs.filter(d => d.deletedAt === null && (!folder || d.folderId === folder.id) && (!kind || classify(docText(d)) === kind) &&
    (tagMode === 'untagged' ? !d.tags.length : !tags.length || (tagMode === 'all' ? tags.every(t => d.tags.includes(t)) : tags.some(t => d.tags.includes(t))))), sort)
  const names = state.folders.map(f => f.name)
  const selected = (picked ?? []).map(id => state.docs.find(d => d.id === id)!).filter(Boolean)
  const live = state.docs.filter(d => d.deletedAt === null)
  const recentDocs = state.settings.recentDocs.flatMap(id => live.filter(d => d.id === id))
  const recentFolders = state.settings.recentFolders.flatMap(id => state.folders.filter(f => f.id === id)).slice(0, 2)
  const menuFolder = state.folders.find(f => f.id === menu), menuDoc = live.find(d => d.id === menu)
  const open = (d: Doc) => picked ? setPicked(picked.includes(d.id) ? picked.filter(i => i !== d.id) : [...picked, d.id]) : go(`doc/${d.id}`)

  return <>
    <header><h1>{folder ? folder.name : t("Your desk")}</h1>{folder && <button onClick={() => go('')}>{t("Back")}</button>}</header>
    <input type="search" aria-label={t("Search names and page text")} placeholder={t("Search names and page text")} value={query} onChange={e => setQuery(e.target.value)} />
    {!query && state.recent.length > 0 && <details><summary>{t("Recent searches")}</summary><div className="chips">{state.recent.map(r => <button key={r} onClick={() => setQuery(r)}>{r}</button>)}<button onClick={() => change(s => ({ ...s, recent: [] }))}>{t("Clear searches")}</button></div></details>}
    {state.settings.tags.length > 0 && <div className="chips" aria-label={t("Filter by tag")}>
      {state.settings.tags.map(t => <button key={t} aria-pressed={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t])}>#{t}</button>)}
      <select aria-label={t("Tag match")} value={tagMode} onChange={e => setTagMode(e.target.value as typeof tagMode)}><option value="any">{t("Any tag")}</option><option value="all">{t("All tags")}</option><option value="untagged">{t("Untagged")}</option></select></div>}
    {query.trim() ? <SearchResults docs={docs} query={query} onQuery={setQuery} /> : <>
    <div className="actions">
      <button className="primary" onClick={() => go(folder ? `scan//${folder.id}` : 'scan')}>{state.draft?.pages.length ? t("Resume scan ({0})", state.draft.pages.length) : t("Scan")}</button>
      <ImportButton label={t("Import images")} onPages={pages => { const d = newDoc(state, pages, folderId); change(s => ({ ...s, docs: [...s.docs, d] })); go(`doc/${d.id}`) }} />
      {folder ? <button onClick={() => setMenu(folder.id)}>{t("Folder options")}</button> : <button onClick={() => setNaming(true)}>{t("New folder")}</button>}
    </div>
    {!folder && <>
      <h2 className="small">{t("Favourite tools")}</h2>
      <div className="chips" aria-label={t("Favourite tools")}>{favourites(state.settings.uses).map(([route, label]) => <button key={route} onClick={() => go(route)}>{t(label)}</button>)}</div>
      {recentDocs.length > 0 && <><h2 className="small">{t("Recent")}</h2><div className="shelf" aria-label={t("Recent")}>
        {recentFolders.map(f => <button key={f.id} className="card folder" onClick={() => go(`folder/${f.id}`)}>{f.name}</button>)}
        {recentDocs.map(d => <button key={d.id} className="card" onClick={() => go(`doc/${d.id}`)}><span className="thumb">{d.pages[0] && <Preview page={d.pages[0]} size={160} alt="" />}</span>{d.name}</button>)}</div></>}
      {state.settings.tips && state.settings.tipDay !== today() && <p className="tip">{state.settings.kit && <Kit size={36} />}<span>{t(dailyTip(Date.now()))}</span><button aria-label={t("Close tip")} onClick={() => change(s => ({ ...s, settings: { ...s.settings, tipDay: today() } }))}>×</button></p>}
    </>}
    {!folder && state.folders.length > 0 && <><h2 className="small">{t("Folders")}</h2><div className="shelf" aria-label={t("Folders")}>
      {state.folders.map(f => <span key={f.id} className="card folder"><button onClick={() => go(`folder/${f.id}`)}>{f.name} ({state.docs.filter(d => d.folderId === f.id && d.deletedAt === null).length})</button><button aria-label={t("Options for folder {0}", f.name)} onClick={() => setMenu(f.id)}>⋯</button></span>)}</div></>}
    {live.some(d => d.pages.some(p => p.text)) && <details><summary>{t("Browse by type")}</summary><div className="chips">{KINDS.map(k => [k, live.filter(d => classify(docText(d)) === k).length] as const).filter(([k, n]) => n || k === kind).map(([k, n]) =>
      <button key={k} aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>{t(k)} ({n})</button>)}</div></details>}
    <div className="row">
      <select aria-label={t("Sort")} value={sort} onChange={e => setSort(e.target.value as Sort)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select>
      <button aria-pressed={state.settings.grid} onClick={() => change(s => ({ ...s, settings: { ...s.settings, grid: !s.settings.grid } }))}>{t("Grid view")}</button>
      <button onClick={() => setPicked(picked ? null : [])}>{picked ? t("Cancel selection") : t("Select")}</button>
      {picked && <button className="primary" disabled={!selected.length} onClick={() => setMerging(true)}>{t("Merge {0} to PDF", selected.length)}</button>}
      {picked && <button disabled={!selected.length} onClick={() => { change(s => selected.reduce((acc, d) => patchDoc(acc, d.id, { deletedAt: Date.now() }), s)); setPicked(null) }}>{t("Delete selected")}</button>}
    </div>
    {!folder && docs.length > 0 && <h2 className="small">{t("Documents")}</h2>}
    {!docs.length && <p className="empty">{state.settings.kit && <Kit size={72} />}<br />{tags.length || tagMode === 'untagged' ? t("Nothing matches. Try fewer words or tags.") : t("No documents yet. Import images to make your first one.")}</p>}
    <ul className={state.settings.grid ? 'grid docs' : 'list'}>{docs.map(d => <li key={d.id}><button className="open" aria-pressed={picked ? picked.includes(d.id) : undefined} onClick={() => open(d)}>
      <span className="thumb">{d.pages[0] && <Preview page={d.pages[0]} size={240} alt="" />}</span>
      <span><b>{d.name}</b><small>{d.pages.length === 1 ? t("1 page") : t("{0} pages", d.pages.length)} · {new Date(d.updated).toLocaleDateString()}{d.pages.some(p => p.needsReview) && t(" · Check crop")}</small></span>
    </button>{!picked && <button className="more" aria-label={t("Options for {0}", d.name)} onClick={() => setMenu(d.id)}>⋯</button>}</li>)}</ul>
    </>}
    {naming && <NameSheet title={t("New folder")} initial={uniqueName(t('New folder'), names)} existing={names} onClose={() => setNaming(false)}
      onSave={name => change(s => ({ ...s, folders: [...s.folders, { id: crypto.randomUUID(), name, created: Date.now() }] }))} />}
    {menuFolder && <FolderMenu folder={menuFolder} onClose={() => setMenu(null)} />}
    {menuDoc && <DocMenu doc={menuDoc} onClose={() => setMenu(null)} />}
    {merging && <ExportSheet name="Merged" pages={selected.flatMap(d => d.pages)} onClose={() => setMerging(false)} />}
  </>
}
