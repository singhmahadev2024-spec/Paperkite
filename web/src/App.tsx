import { loadLang, resolveLang, setLang, t } from './i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import { collectGarbage, loadState, saveState, type State } from './db'
import { Document } from './Document'
import { Home } from './Home'
import { PageEditor } from './PageEditor'
import { Settings, Trash } from './Settings'
import { Signatures } from './Signatures'
import { SignPage } from './SignPage'
import { ImageToText, Tool, Tools } from './tools/Tools'
import { PageText } from './PageText'
import { Qr } from './Qr'
import { Feedback, Help, Legal } from './Help'
import { remember } from './core/gesture'
import { Onboarding } from './Onboarding'
import { FAVOURITE_CHOICES } from './core/favourites'
import { Retake, Scan } from './Scan'
import { useIndexer } from './useIndexer'
import { newDoc, StoreContext } from './store'
import { listen, updateWidgets } from './android'
import { favourites } from './core/favourites'
import { ImportButton, Sheet } from './ui'
import { importImage } from './render'
import { describe, handoff, type Source } from './tools/shared'
import type { Page } from './core/library'

export function App() {
  const [state, setState] = useState<State | null>(null)
  const [route, setRoute] = useState(location.hash.slice(1))
  const [working, setWorking] = useState(''), [error, setError] = useState('')
  const [arrived, setArrived] = useState<Page[] | null>(null)
  useEffect(() => {
    loadState().then(async s => { await collectGarbage(s); setState(s) }).catch(() => setError(t("Could not open storage. Turn off private browsing and reload.")))
    const onHash = () => setRoute(location.hash.slice(1))
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => { if (state) saveState(state).catch(() => setError(t("Could not save. Free some space and try again."))) }, [state])
  useEffect(() => { document.documentElement.dataset.theme = state?.settings.theme ?? 'system' }, [state?.settings.theme])
  useEffect(() => { if (state) document.documentElement.style.setProperty('--side', `${state.settings.side}px`) }, [state?.settings.side])
  const change = useCallback((fn: (s: State) => State) => setState(s => s && fn(s)), [])
  const go = useCallback((to: string) => { location.hash = to }, [])
  const busy = useCallback(async (label: string, job: () => Promise<void>) => {
    setWorking(label); setError('')
    try { await job() } catch { setError(t("{0} failed. Check the file and password, or try fewer or smaller pages.", label)) } finally { setWorking('') }
  }, [])
  useIndexer(state, change)
  const wanted = state ? resolveLang(state.settings.lang, navigator.language) : 'en'
  const [ready, setReady] = useState('en')
  useEffect(() => { loadLang(wanted).then(() => setReady(wanted), () => {}) }, [wanted])
  const [undo, setUndo] = useState<string[]>([])
  const gone = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!state) return
    const now = new Set(state.docs.filter(d => d.deletedAt !== null).map(d => d.id))
    const fresh = gone.current ? [...now].filter(id => !gone.current!.has(id)) : []
    gone.current = now
    if (fresh.length) setUndo(fresh)
    else setUndo(u => u.every(id => now.has(id)) ? u : [])
  }, [state?.docs])
  useEffect(() => { if (undo.length) { const timer = setTimeout(() => setUndo([]), 8000); return () => clearTimeout(timer) } }, [undo])
  const place = useCallback((pages: Page[], into: string) => {
    setArrived(null)
    change(s => {
      const old = s.docs.find(d => d.id === into)
      const doc = old ? { ...old, pages: [...old.pages, ...pages], updated: Date.now() } : newDoc(s, pages, null)
      queueMicrotask(() => go(`doc/${doc.id}`))
      return { ...s, docs: old ? s.docs.map(d => d.id === into ? doc : d) : [...s.docs, doc] }
    })
  }, [change, go])
  const hasDocs = !!state?.docs.some(d => d.deletedAt === null)
  // an empty library has nothing to add to
  useEffect(() => { if (arrived && !hasDocs) place(arrived, '') }, [arrived, hasDocs, place])
  const widgets = state && JSON.stringify([
    state.settings.recentDocs.flatMap(id => state.docs.filter(d => d.id === id && d.deletedAt === null)).slice(0, 4).map(d => ({ route: `doc/${d.id}`, label: d.name })),
    favourites(state.settings.uses).map(([to, label]) => ({ route: to, label: t(label) })),
  ])
  useEffect(() => { if (widgets) updateWidgets(...(JSON.parse(widgets) as Parameters<typeof updateWidgets>)) }, [widgets])
  // files that another app opened or shared with the Android app
  const loaded = !!state
  useEffect(() => {
    if (loaded) listen(files => busy(t("Importing images"), async () => {
      const pdfs: Source[] = [], pages: Page[] = []
      for (const f of files) {
        if (f.mime === 'application/pdf' || /\.pdf$/i.test(f.name)) pdfs.push(await describe(f.name, f.bytes))
        else pages.push(await importImage(new Blob([f.bytes as BlobPart], { type: f.mime })))
      }
      // with documents already there, ask where the images should go
      if (pages.length) setArrived(pages)
      if (pdfs.length) {
        handoff.files = pdfs
        go('tools')
        setTimeout(() => go(pdfs.length > 1 ? 'tool/merge' : 'tool/reader'), 50)
      }
    }))
  }, [loaded, busy, change, go])
  // remember what was opened last for the Home rows
  useEffect(() => {
    const [screen, id] = route.split('/')
    if (screen === 'doc') change(s => ({ ...s, settings: { ...s.settings, recentDocs: remember(s.settings.recentDocs, id) } }))
    if (screen === 'folder') change(s => ({ ...s, settings: { ...s.settings, recentFolders: remember(s.settings.recentFolders, id) } }))
  }, [route, change, !!state])
  // count tool visits so Home can offer the ones you use
  useEffect(() => {
    if (FAVOURITE_CHOICES.some(f => f[0] === route)) change(s => ({ ...s, settings: { ...s.settings, uses: { ...s.settings.uses, [route]: (s.settings.uses[route] ?? 0) + 1 } } }))
  }, [route, change])
  if (!state) return <main aria-busy={!error}>{error ? <p className="empty">{error}</p> : <><h1>{t("Opening your desk…")}</h1>{[1, 2, 3, 4].map(i => <div key={i} className="placeholder"><span className="shimmer" /></div>)}</>}</main>
  const [screen, a, b, c] = route.split('/')
  const lang = ready
  setLang(lang)
  document.documentElement.lang = lang
  if (!state.settings.onboarded) return <StoreContext.Provider value={{ state, change, go, busy }}><Onboarding /></StoreContext.Provider>
  return <StoreContext.Provider value={{ state, change, go, busy }}>
    <main key={lang}>
      {error && <p role="alert">{error}</p>}
      {screen === 'doc' ? <Document key={a} id={a} /> : screen === 'page' ? <PageEditor key={b} docId={a} pageId={b} />
        : screen === 'help' ? <Help id={a ?? ''} /> : screen === 'feedback' ? <Feedback /> : screen === 'legal' ? <Legal page={a} /> : screen === 'import' ? <><header><h1>{t("Import")}</h1></header><div className="actions"><ImportButton label={t("Choose images")} className="primary" onPages={pages => place(pages, '')} /></div></> : screen === 'retake' ? <Retake key={b} docId={a} pageId={b} /> : screen === 'scan' ? <Scan docId={a ?? ''} folderId={b ?? ''} mode={c === 'document' || c === 'id' || c === 'book' ? c : ''} /> : screen === 'text' ? <PageText key={b} docId={a} pageId={b} /> : screen === 'qr' ? <Qr /> : screen === 'totext' ? <ImageToText />
        : screen === 'sign' ? <SignPage key={b} docId={a} pageId={b} /> : screen === 'tools' ? <Tools /> : screen === 'tool' ? <Tool key={a} id={a} />
        : screen === 'signatures' ? <Signatures /> : screen === 'trash' ? <Trash /> : screen === 'settings' ? <Settings /> : <Home key={screen === 'folder' ? a : 'home'} folderId={screen === 'folder' ? a : null} />}
    </main>
    <nav><button aria-current={!screen || undefined} onClick={() => go('')}>{t("Home")}</button><button aria-current={screen === 'scan' || undefined} onClick={() => go('scan')}>{t("Scan")}</button><button aria-current={['tools', 'tool', 'signatures', 'qr', 'totext'].includes(screen) || undefined} onClick={() => go('tools')}>{t("Tools")}</button><button aria-current={['settings', 'trash', 'help', 'feedback', 'legal'].includes(screen) || undefined} onClick={() => go('settings')}>{t("Settings")}</button></nav>
    {arrived && hasDocs && <Sheet title={t("Where should these images go? ({0})", arrived.length)} onClose={() => setArrived(null)}>
      <button className="primary" onClick={() => place(arrived, '')}>{t("New document")}</button>
      <ul className="list">{state.docs.filter(d => d.deletedAt === null).sort((x, y) => y.updated - x.updated).slice(0, 30).map(d => <li key={d.id}><button onClick={() => place(arrived, d.id)}>{t("Add to {0}", d.name)}</button></li>)}</ul>
    </Sheet>}
    {undo.length > 0 && <div className="undo" role="status"><span>{t("Deleted: {0}", undo.length)}</span>
      <button onClick={() => { change(s => ({ ...s, docs: s.docs.map(d => undo.includes(d.id) ? { ...d, deletedAt: null, folderId: s.folders.some(f => f.id === d.folderId) ? d.folderId : null } : d) })); setUndo([]) }}>{t("Undo")}</button></div>}
    {working && <div className="busy" role="status">{working}…</div>}
  </StoreContext.Provider>
}
