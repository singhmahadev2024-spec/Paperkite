import { setLang, t } from './i18n'
import { useCallback, useEffect, useState } from 'react'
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
import { listen } from './android'
import { importImage } from './render'
import { describe, handoff, type Source } from './tools/shared'
import type { Page } from './core/library'

export function App() {
  const [state, setState] = useState<State | null>(null)
  const [route, setRoute] = useState(location.hash.slice(1))
  const [working, setWorking] = useState(''), [error, setError] = useState('')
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
  // files that another app opened or shared with the Android app
  const loaded = !!state
  useEffect(() => {
    if (loaded) listen(files => busy(t("Importing images"), async () => {
      const pdfs: Source[] = [], pages: Page[] = []
      for (const f of files) {
        if (f.mime === 'application/pdf' || /\.pdf$/i.test(f.name)) pdfs.push(await describe(f.name, f.bytes))
        else pages.push(await importImage(new Blob([f.bytes as BlobPart], { type: f.mime })))
      }
      if (pages.length) change(s => {
        const doc = newDoc(s, pages, null)
        queueMicrotask(() => go(`doc/${doc.id}`))
        return { ...s, docs: [...s.docs, doc] }
      })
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
  setLang(state.settings.lang)
  document.documentElement.lang = state.settings.lang
  if (!state.settings.onboarded) return <StoreContext.Provider value={{ state, change, go, busy }}><Onboarding /></StoreContext.Provider>
  return <StoreContext.Provider value={{ state, change, go, busy }}>
    <main key={state.settings.lang}>
      {error && <p role="alert">{error}</p>}
      {screen === 'doc' ? <Document key={a} id={a} /> : screen === 'page' ? <PageEditor key={b} docId={a} pageId={b} />
        : screen === 'help' ? <Help id={a ?? ''} /> : screen === 'feedback' ? <Feedback /> : screen === 'legal' ? <Legal page={a} /> : screen === 'retake' ? <Retake key={b} docId={a} pageId={b} /> : screen === 'scan' ? <Scan docId={a ?? ''} folderId={b ?? ''} mode={c === 'document' || c === 'id' || c === 'book' ? c : ''} /> : screen === 'text' ? <PageText key={b} docId={a} pageId={b} /> : screen === 'qr' ? <Qr /> : screen === 'totext' ? <ImageToText />
        : screen === 'sign' ? <SignPage key={b} docId={a} pageId={b} /> : screen === 'tools' ? <Tools /> : screen === 'tool' ? <Tool key={a} id={a} />
        : screen === 'signatures' ? <Signatures /> : screen === 'trash' ? <Trash /> : screen === 'settings' ? <Settings /> : <Home key={screen === 'folder' ? a : 'home'} folderId={screen === 'folder' ? a : null} />}
    </main>
    <nav><button aria-current={!screen || undefined} onClick={() => go('')}>{t("Home")}</button><button aria-current={screen === 'scan' || undefined} onClick={() => go('scan')}>{t("Scan")}</button><button aria-current={['tools', 'tool', 'signatures', 'qr', 'totext'].includes(screen) || undefined} onClick={() => go('tools')}>{t("Tools")}</button><button aria-current={['settings', 'trash', 'help', 'feedback', 'legal'].includes(screen) || undefined} onClick={() => go('settings')}>{t("Settings")}</button></nav>
    {working && <div className="busy" role="status">{working}…</div>}
  </StoreContext.Provider>
}
