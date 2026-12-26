import { useState } from 'react'
import { classify, didYouMean, docText, highlight, KINDS, search, type Kind, type Scope } from './core/search'
import type { Doc } from './core/library'
import { useStore } from './store'
import { pending } from './useIndexer'
import { Preview, Sheet } from './ui'

const Marked = ({ text, query }: { text: string; query: string }) => <>{highlight(text, query).map((r, i) => r.hit ? <mark key={i}>{r.s}</mark> : r.s)}</>

export function SearchResults({ docs, query, onQuery }: { docs: Doc[]; query: string; onQuery: (q: string) => void }) {
  const { state, change, go } = useStore()
  const [peek, setPeek] = useState<{ doc: Doc; page: number } | null>(null)
  const [scope, setScope] = useState<Scope>('everywhere'), [kind, setKind] = useState<Kind | 'all'>('all')
  const pool = kind === 'all' ? docs : docs.filter(d => classify(docText(d)) === kind)
  const hits = search(pool, query, scope), suggestion = hits.length ? null : didYouMean(pool, query), waiting = pending(state).length
  const remember = () => change(s => ({ ...s, recent: [query.trim(), ...s.recent.filter(r => r !== query.trim())].slice(0, 8) }))
  return <>
    <div className="chips" aria-label="Where to search">{([['everywhere', 'Everywhere'], ['names', 'Names'], ['text', 'Text in pages']] as const).map(([v, l]) => <button key={v} aria-pressed={scope === v} onClick={() => setScope(v)}>{l}</button>)}
      <select aria-label="Document type" value={kind} onChange={e => setKind(e.target.value as Kind | 'all')}><option value="all">All types</option>{KINDS.map(k => <option key={k}>{k}</option>)}</select></div>
    {waiting > 0 && <p role="status">Still reading {waiting} {waiting === 1 ? 'page' : 'pages'}. Results may be incomplete.</p>}
    {suggestion && <p>Did you mean <button onClick={() => onQuery(suggestion)}>{suggestion}</button>?</p>}
    {!hits.length && <p className="empty">Nothing matches. Try fewer words or another filter.</p>}
    <ul className="list">{hits.map(({ doc, page, snippet }) => <li key={doc.id}><button onClick={() => { remember(); go(page === null ? `doc/${doc.id}` : `page/${doc.id}/${doc.pages[page].id}`) }}>
      <span className="thumb">{doc.pages[page ?? 0] && <Preview page={doc.pages[page ?? 0]} size={160} alt="" />}</span>
      <span><b><Marked text={doc.name} query={query} /></b><small>{page === null ? 'Name match' : <>Page {page + 1}: <Marked text={snippet} query={query} /></>}</small></span>
    </button>{page !== null && <button className="more" aria-label={`Preview ${doc.name}`} onClick={() => setPeek({ doc, page })}>Preview</button>}</li>)}</ul>
    {peek && <Sheet title={`${peek.doc.name}, page ${peek.page + 1}`} onClose={() => setPeek(null)}>
      <div className="crop"><Preview page={peek.doc.pages[peek.page]} size={900} alt="Matching page" />
        {peek.doc.pages[peek.page].text?.words.filter(w => highlight(w.t, query).some(r => r.hit)).map((w, i) => <span key={i} className="found" style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%` }} />)}</div>
      <button className="primary" onClick={() => { remember(); go(`page/${peek.doc.id}/${peek.doc.pages[peek.page].id}`) }}>Open page</button>
    </Sheet>}
  </>
}
