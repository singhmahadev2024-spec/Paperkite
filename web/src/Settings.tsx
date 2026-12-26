import { useEffect, useState } from 'react'
import { TRASH_DAYS } from './core/library'
import { fillTemplate } from './core/naming'
import { clearImages, emptyState, type Settings as S } from './db'
import { patchDoc, useStore } from './store'

export function Trash() {
  const { state, change } = useStore()
  const gone = state.docs.filter(d => d.deletedAt !== null)
  return <>
    <header><h1>Recently deleted</h1></header>
    <p>Documents are removed for good after {TRASH_DAYS} days.</p>
    {!gone.length && <p className="empty">Nothing here.</p>}
    <ul className="list">{gone.map(d => <li key={d.id} className="row"><b>{d.name}</b>
      <button onClick={() => change(s => patchDoc(s, d.id, { deletedAt: null, folderId: s.folders.some(f => f.id === d.folderId) ? d.folderId : null }))}>Restore</button>
      <button onClick={() => { if (confirm(`Delete "${d.name}" for good?`)) change(s => ({ ...s, docs: s.docs.filter(x => x.id !== d.id) })) }}>Delete for good</button></li>)}</ul>
  </>
}

export function Settings() {
  const { state, change, go } = useStore()
  const [template, setTemplate] = useState(''), [usage, setUsage] = useState('')
  const set = (patch: Partial<S>) => change(s => ({ ...s, settings: { ...s.settings, ...patch } }))
  const { settings } = state
  useEffect(() => { navigator.storage?.estimate().then(e => setUsage(`${((e.usage ?? 0) / 1048576).toFixed(1)} MB used on this device`)) }, [state])
  return <>
    <header><h1>Settings</h1></header>
    <label>Theme<select value={settings.theme} onChange={e => set({ theme: e.target.value as S['theme'] })}>
      <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option><option value="black">Pure black</option></select></label>
    <label className="wide-only">Sidebar width: {settings.side}px<input type="range" min={140} max={320} step={10} value={settings.side} onChange={e => set({ side: Number(e.target.value) })} /></label>
    <button onClick={() => go('trash')}>Recently deleted</button>
    <h2>Helper</h2>
    <label className="check"><input type="checkbox" checked={settings.kit} onChange={e => set({ kit: e.target.checked })} /> Show Kit</label>
    <label className="check"><input type="checkbox" checked={settings.tips} onChange={e => set({ tips: e.target.checked })} /> Daily tip on Home</label>
    <h2>Text recognition</h2>
    <label>Languages on your pages<select value={settings.ocr} onChange={e => set({ ocr: e.target.value })}>
      <option value="eng">English</option><option value="hin">Hindi</option><option value="eng+hin">English and Hindi</option></select></label>
    <p>Pages are read on this device. Changing the language reads them again.</p>
    <h2>Naming templates</h2>
    <p>Use {'{date} {time} {datetime} {iso} {year} {month} {day} {weekday} {n}'}.</p>
    <label>Default for new documents<select value={settings.defaultTemplate} onChange={e => set({ defaultTemplate: e.target.value })}>
      {[...new Set(['Scan {datetime}', ...settings.templates])].map(t => <option key={t}>{t}</option>)}</select></label>
    <form onSubmit={e => { e.preventDefault(); if (template.trim()) { set({ templates: [...new Set([...settings.templates, template.trim()])] }); setTemplate('') } }}>
      <label>New template<input value={template} onChange={e => setTemplate(e.target.value)} /></label>
      {template && <p>Preview: {fillTemplate(template, new Date(), [])}</p>}<button>Add template</button></form>
    {settings.templates.map(t => <div className="row" key={t}><span>{t}</span><button onClick={() => set({ templates: settings.templates.filter(x => x !== t), defaultTemplate: settings.defaultTemplate === t ? 'Scan {datetime}' : settings.defaultTemplate })}>Remove</button></div>)}
    <h2>Tags</h2>
    {!settings.tags.length && <p>Add tags from a document.</p>}
    {settings.tags.map(t => <div className="row" key={t}><span>#{t} ({state.docs.filter(d => d.tags.includes(t)).length})</span>
      <button onClick={() => {
        const name = prompt('New tag name', t)?.trim()
        if (!name || settings.tags.some(x => x !== t && x.toLowerCase() === name.toLowerCase())) return
        change(s => ({ ...s, settings: { ...s.settings, tags: s.settings.tags.map(x => x === t ? name : x) }, docs: s.docs.map(d => ({ ...d, tags: d.tags.map(x => x === t ? name : x) })) }))
      }}>Rename</button>
      <button onClick={() => change(s => ({ ...s, settings: { ...s.settings, tags: s.settings.tags.filter(x => x !== t) }, docs: s.docs.map(d => ({ ...d, tags: d.tags.filter(x => x !== t) })) }))}>Remove</button></div>)}
    <h2>Storage</h2>
    <p>{usage}</p>
    <button onClick={async () => {
      if (!confirm('Delete every document, folder and tag? This cannot be undone.')) return
      await clearImages()
      change(s => ({ ...emptyState(), settings: { ...s.settings, tags: [], uses: {} } }))
    }}>Clear all data</button>
    <h2>Help and about</h2>
    <div className="tools">
      <button onClick={() => go('help')}>Help</button><button onClick={() => go('feedback')}>Send feedback</button>
      <button onClick={() => go('legal/privacy')}>Privacy</button><button onClick={() => go('legal/terms')}>Terms of use</button>
      <button onClick={() => go('legal/licenses')}>Licenses</button><button onClick={() => set({ onboarded: false })}>Show introduction</button>
    </div>
    <p>Paperkite keeps your files in this browser and uploads nothing.</p>
  </>
}
