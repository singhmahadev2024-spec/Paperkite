import type { State } from './db'
import type { Doc } from './core/library'
import { LANGUAGES, t } from './i18n'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { chooseSaveFolder, clearSaveFolder, inAndroid, saveFolder } from './android'
import { TRASH_DAYS } from './core/library'
import { OCR_LANGUAGES, toggleLanguage } from './core/languages'
import { fillTemplate } from './core/naming'
import { clearImages, emptyState, photoBytes, type Settings as S } from './db'
import { patchDoc, useStore } from './store'

const restore = (s: State, d: Doc) => patchDoc(s, d.id, { deletedAt: null, folderId: s.folders.some(f => f.id === d.folderId) ? d.folderId : null })

function SaveFolder() {
  const folder = useSyncExternalStore(saveFolder.watch, saveFolder.name)
  return <><p>{folder ? t("Saved files go to: {0}", folder) : t("Saved files go to Downloads and Pictures, in a Paperkite folder.")}</p>
    <div className="row"><button onClick={chooseSaveFolder}>{t("Choose save folder")}</button>{folder && <button onClick={clearSaveFolder}>{t("Use the usual places")}</button>}</div></>
}

export function Trash() {
  const { state, change } = useStore()
  const gone = state.docs.filter(d => d.deletedAt !== null)
  const [chosen, setChosen] = useState<string[]>([])
  const picked = gone.filter(d => chosen.includes(d.id))
  return <>
    <header><h1>{t("Recently deleted")}</h1></header>
    <p>{t("Documents are removed for good after {0} days.", TRASH_DAYS)}</p>
    {!gone.length && <p className="empty">{t("Nothing here.")}</p>}
    {gone.length > 1 && <div className="row"><button onClick={() => change(s => gone.reduce((acc, d) => restore(acc, d), s))}>{t("Restore all")}</button>
      <button onClick={() => { if (confirm(t("Delete all {0} documents for good?", gone.length))) change(s => ({ ...s, docs: s.docs.filter(d => d.deletedAt === null) })) }}>{t("Empty Recently deleted")}</button></div>}
    {picked.length > 0 && <div className="row"><button onClick={() => { change(s => picked.reduce((acc, d) => restore(acc, d), s)); setChosen([]) }}>{t("Restore selected ({0})", picked.length)}</button>
      <button onClick={() => { if (confirm(t("Delete all {0} documents for good?", picked.length))) { change(s => ({ ...s, docs: s.docs.filter(d => !chosen.includes(d.id)) })); setChosen([]) } }}>{t("Delete selected for good")}</button></div>}
    <ul className="list">{gone.map(d => <li key={d.id} className="row"><label className="check"><input type="checkbox" checked={chosen.includes(d.id)} onChange={() => setChosen(chosen.includes(d.id) ? chosen.filter(i => i !== d.id) : [...chosen, d.id])} />{" "}<b>{d.name}</b></label><small>{t("Days left: {0}", Math.max(0, Math.ceil(TRASH_DAYS - (Date.now() - d.deletedAt!) / 864e5)))}</small>
      <button onClick={() => change(s => restore(s, d))}>{t("Restore")}</button>
      <button onClick={() => { if (confirm(t("Delete \"{0}\" for good?", d.name))) change(s => ({ ...s, docs: s.docs.filter(x => x.id !== d.id) })) }}>{t("Delete for good")}</button></li>)}</ul>
  </>
}

export function Settings() {
  const { state, change, go } = useStore()
  const [template, setTemplate] = useState(''), [usage, setUsage] = useState('')
  const [photos, setPhotos] = useState<{ used: number; deleted: number } | null>(null)
  useEffect(() => { let live = true; photoBytes(state).then(p => { if (live) setPhotos(p) }).catch(() => {}); return () => { live = false } }, [state.docs, state.draft])
  const set = (patch: Partial<S>) => change(s => ({ ...s, settings: { ...s.settings, ...patch } }))
  const { settings } = state
  useEffect(() => { navigator.storage?.estimate().then(e => setUsage(t("{0} MB used on this device", ((e.usage ?? 0) / 1048576).toFixed(1)))) }, [state])
  return <>
    <header><h1>{t("Settings")}</h1></header>
    <label>App language / {t("Your language")}<select value={settings.lang} onChange={e => set({ lang: e.target.value as S['lang'] })}>
      <option value="system">{t("Follow system")}</option>{LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
    <label>{t("Theme")}<select value={settings.theme} onChange={e => set({ theme: e.target.value as S['theme'] })}>
      <option value="system">{t("System")}</option><option value="light">{t("Light")}</option><option value="dark">{t("Dark")}</option><option value="black">{t("Pure black")}</option></select></label>
    <label className="wide-only">{t("Sidebar width: {0}px", settings.side)}<input type="range" min={140} max={320} step={10} value={settings.side} onChange={e => set({ side: Number(e.target.value) })} /></label>
    <button onClick={() => go('trash')}>{t("Recently deleted")}</button>
    {inAndroid && <SaveFolder />}
    <button onClick={() => {
      const docs = state.docs.filter(d => d.deletedAt === null && !d.pages.length), folders = state.folders.filter(f => !state.docs.some(d => d.folderId === f.id && d.pages.length))
      if (!docs.length && !folders.length) alert(t("Nothing to remove."))
      else if (confirm(t("Remove empty items? Documents: {0}. Folders: {1}.", docs.length, folders.length)))
        change(s => ({ ...s, folders: s.folders.filter(f => !folders.some(x => x.id === f.id)), docs: s.docs.filter(d => !docs.some(x => x.id === d.id)) }))
    }}>{t("Remove empty documents and folders")}</button>
    <h2>{t("Helper")}</h2>
    <label className="check"><input type="checkbox" checked={settings.kit} onChange={e => set({ kit: e.target.checked })} />{" "}{t("Show Kit")}</label>
    <label className="check"><input type="checkbox" checked={settings.tips} onChange={e => set({ tips: e.target.checked })} />{" "}{t("Daily tip on Home")}</label>
    <h2>{t("Text recognition")}</h2>
    <fieldset><legend>{t("Languages on your pages")}</legend>
      {OCR_LANGUAGES.map(l => <label className="check" key={l.id}><input type="checkbox" checked={settings.ocr.split('+').includes(l.id)} onChange={() => set({ ocr: toggleLanguage(settings.ocr, l.id) })} />
        <span lang={l.code}>{l.native}</span>{l.native !== t(l.name) && <small>{t(l.name)}</small>}</label>)}
    </fieldset>
    <p>{t("Choose only the ones you need: each one makes reading slower.")}</p>
    <p>{t("Pages are read on this device. Changing the language reads them again.")}</p>
    <h2>{t("Naming templates")}</h2>
    <p>{t("Use {0}.", '{date} {time} {datetime} {iso} {year} {month} {day} {weekday} {n}')}</p>
    <label>{t("Default for new documents")}<select value={settings.defaultTemplate} onChange={e => set({ defaultTemplate: e.target.value })}>
      {[...new Set(['Scan {datetime}', ...settings.templates])].map(tpl => <option key={tpl}>{tpl}</option>)}</select></label>
    <form onSubmit={e => { e.preventDefault(); if (template.trim()) { set({ templates: [...new Set([...settings.templates, template.trim()])] }); setTemplate('') } }}>
      <label>{t("New template")}<input value={template} onChange={e => setTemplate(e.target.value)} /></label>
      {template && <p>{t("Preview:")}{" "}{fillTemplate(template, new Date(), [])}</p>}<button>{t("Add template")}</button></form>
    {settings.templates.map(tpl => <div className="row" key={tpl}><span>{tpl}</span><button onClick={() => {
      const next = prompt(t("Edit template"), tpl)?.trim()
      if (next && !settings.templates.includes(next)) set({ templates: settings.templates.map(x => x === tpl ? next : x), defaultTemplate: settings.defaultTemplate === tpl ? next : settings.defaultTemplate })
    }}>{t("Edit")}</button><button onClick={() => set({ templates: settings.templates.filter(x => x !== tpl), defaultTemplate: settings.defaultTemplate === tpl ? 'Scan {datetime}' : settings.defaultTemplate })}>{t("Remove")}</button></div>)}
    <h2>{t("Tags")}</h2>
    {!settings.tags.length && <p>{t("Add tags from a document.")}</p>}
    {settings.tags.map(tag => <div className="row" key={tag}><span>#{tag} ({state.docs.filter(d => d.tags.includes(tag)).length})</span>
      <button onClick={() => {
        const name = prompt(t("New tag name"), tag)?.trim()
        if (!name || settings.tags.some(x => x !== tag && x.toLowerCase() === name.toLowerCase())) return
        change(s => ({ ...s, settings: { ...s.settings, tags: s.settings.tags.map(x => x === tag ? name : x) }, docs: s.docs.map(d => ({ ...d, tags: d.tags.map(x => x === tag ? name : x) })) }))
      }}>{t("Rename")}</button>
      <button onClick={() => change(s => ({ ...s, settings: { ...s.settings, tags: s.settings.tags.filter(x => x !== tag) }, docs: s.docs.map(d => ({ ...d, tags: d.tags.filter(x => x !== tag) })) }))}>{t("Remove")}</button></div>)}
    <h2>{t("Storage")}</h2>
    <p>{usage}</p>
    {photos && <ul><li>{t("Page photos: {0} MB", (photos.used / 1048576).toFixed(1))}</li><li>{t("Recently deleted: {0} MB", (photos.deleted / 1048576).toFixed(1))}</li></ul>}
    <button onClick={async () => {
      if (!confirm(t("Delete every document, folder and tag? This cannot be undone."))) return
      await clearImages()
      change(s => ({ ...emptyState(), settings: { ...s.settings, tags: [], uses: {} } }))
    }}>{t("Clear all data")}</button>
    <h2>{t("Help and about")}</h2>
    <div className="tools">
      <button onClick={() => go('help')}>{t("Help")}</button><button onClick={() => go('feedback')}>{t("Send feedback")}</button>
      <button onClick={() => go('legal/privacy')}>{t("Privacy")}</button><button onClick={() => go('legal/terms')}>{t("Terms of use")}</button>
      <button onClick={() => go('legal/licenses')}>{t("Licenses")}</button><button onClick={() => set({ onboarded: false })}>{t("Show introduction")}</button>
    </div>
    <p>{t("Paperkite keeps your files in this browser and uploads nothing.")}</p>
    <p>{t("Version {0}", __VERSION__)} · Apache-2.0</p>
  </>
}
