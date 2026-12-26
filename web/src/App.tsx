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
import { Scan } from './Scan'
import { useIndexer } from './useIndexer'
import { StoreContext } from './store'

export function App() {
  const [state, setState] = useState<State | null>(null)
  const [route, setRoute] = useState(location.hash.slice(1))
  const [working, setWorking] = useState(''), [error, setError] = useState('')
  useEffect(() => {
    loadState().then(async s => { await collectGarbage(s); setState(s) }).catch(() => setError('Could not open storage. Turn off private browsing and reload.'))
    const onHash = () => setRoute(location.hash.slice(1))
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => { if (state) saveState(state).catch(() => setError('Could not save. Free some space and try again.')) }, [state])
  useEffect(() => { document.documentElement.dataset.theme = state?.settings.theme ?? 'system' }, [state?.settings.theme])
  const change = useCallback((fn: (s: State) => State) => setState(s => s && fn(s)), [])
  const go = useCallback((to: string) => { location.hash = to }, [])
  const busy = useCallback(async (label: string, job: () => Promise<void>) => {
    setWorking(label); setError('')
    try { await job() } catch { setError(`${label} failed. Check the file and password, or try fewer or smaller pages.`) } finally { setWorking('') }
  }, [])
  useIndexer(state, change)
  if (!state) return <main><p className="empty">{error || 'Opening your desk…'}</p></main>
  const [screen, a, b] = route.split('/')
  return <StoreContext.Provider value={{ state, change, go, busy }}>
    <main>
      {error && <p role="alert">{error}</p>}
      {screen === 'doc' ? <Document key={a} id={a} /> : screen === 'page' ? <PageEditor key={b} docId={a} pageId={b} />
        : screen === 'scan' ? <Scan docId={a ?? ''} /> : screen === 'text' ? <PageText key={b} docId={a} pageId={b} /> : screen === 'qr' ? <Qr /> : screen === 'totext' ? <ImageToText />
        : screen === 'sign' ? <SignPage key={b} docId={a} pageId={b} /> : screen === 'tools' ? <Tools /> : screen === 'tool' ? <Tool key={a} id={a} />
        : screen === 'signatures' ? <Signatures /> : screen === 'trash' ? <Trash /> : screen === 'settings' ? <Settings /> : <Home key={screen === 'folder' ? a : 'home'} folderId={screen === 'folder' ? a : null} />}
    </main>
    <nav><button aria-current={!screen || undefined} onClick={() => go('')}>Home</button><button aria-current={screen === 'scan' || undefined} onClick={() => go('scan')}>Scan</button><button aria-current={['tools', 'tool', 'signatures', 'qr', 'totext'].includes(screen) || undefined} onClick={() => go('tools')}>Tools</button><button aria-current={screen === 'settings' || undefined} onClick={() => go('settings')}>Settings</button></nav>
    {working && <div className="busy" role="status">{working}…</div>}
  </StoreContext.Provider>
}
