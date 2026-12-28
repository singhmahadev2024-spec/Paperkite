import { t } from './i18n'
import { useState } from 'react'
import { classify, didYouMean, docText, fold, highlight, KINDS, search, type Kind, type Scope } from './core/search'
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
  const hits = search(pool, query, scope)
  const words = fold(query).split(/\s+/).filter(w => w && !w.startsWith('-'))
  const folders = scope === 'text' || kind !== 'all' || !words.length ? [] : state.folders.filter(f => words.every(w => fold(f.name).includes(w.replaceAll('"', ''))))
  const suggestion = hits.length || folders.length ? null : didYouMean(pool, query), waiting = pending(state).length
  const remember = () => change(s => ({ ...s, recent: [query.trim(), ...s.recent.filter(r => r !== query.trim())].slice(0, 8) }))
  return <>
    <div className="chips" aria-label={t("Where to search")}>{([['everywhere', 'Everywhere'], ['names', 'Names'], ['text', 'Text in pages']] as const).map(([v, l]) => <button key={v} aria-pressed={scope === v} onClick={() => setScope(v)}>{t(l)}</button>)}
      <select aria-label={t("Document type")} value={kind} onChange={e => setKind(e.target.value as Kind | 'all')}><option value="all">{t("All types")}</option>{KINDS.map(k => <option key={k} value={k}>{t(k)}</option>)}</select></div>
    {waiting > 0 && <p role="status">{waiting === 1 ? t("Still reading 1 page. Results may be incomplete.") : t("Still reading {0} pages. Results may be incomplete.", waiting)}</p>}
    {suggestion && <p>{t("Did you mean")}{" "}<button onClick={() => onQuery(suggestion)}>{suggestion}</button>?</p>}
    {folders.length > 0 && <div className="chips" aria-label={t("Folders")}>{folders.map(f => <button key={f.id} className="card folder" onClick={() => { remember(); go(`folder/${f.id}`) }}>{f.name}</button>)}</div>}
    {!hits.length && !folders.length && <p className="empty">{t("Nothing matches. Try fewer words or another filter.")}</p>}
    <ul className="list">{hits.map(({ doc, page, snippet }) => <li key={doc.id}><button onClick={() => { remember(); go(page === null ? `doc/${doc.id}` : `page/${doc.id}/${doc.pages[page].id}`) }}>
      <span className="thumb">{doc.pages[page ?? 0] && <Preview page={doc.pages[page ?? 0]} size={160} alt="" />}</span>
      <span><b><Marked text={doc.name} query={query} /></b><small>{page === null ? t("Name match") : <>{t("Page {0}:", page + 1)}{" "}<Marked text={snippet} query={query} /></>}</small></span>
    </button>{page !== null && <button className="more" aria-label={t("Preview {0}", doc.name)} onClick={() => setPeek({ doc, page })}>{t("Preview")}</button>}</li>)}</ul>
    {peek && <Sheet title={t("{0}, page {1}", peek.doc.name, peek.page + 1)} onClose={() => setPeek(null)}>
      <div className="crop"><Preview page={peek.doc.pages[peek.page]} size={900} alt={t("Matching page")} />
        {peek.doc.pages[peek.page].text?.words.filter(w => highlight(w.t, query).some(r => r.hit)).map((w, i) => <span key={i} className="found" style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%` }} />)}</div>
      <button className="primary" onClick={() => { remember(); go(`page/${peek.doc.id}/${peek.doc.pages[peek.page].id}`) }}>{t("Open page")}</button>
    </Sheet>}
  </>
}
