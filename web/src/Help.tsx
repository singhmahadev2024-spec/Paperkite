import { t } from './i18n'
import { useEffect, useState } from 'react'
import { LICENSES } from './help'
import { currentLang } from './i18n'
import { loadHelp, type HelpText } from './helpText'
import { useStore } from './store'
import { download } from './ui'

function useHelpText(): HelpText | null {
  const lang = currentLang()
  const [text, setText] = useState<HelpText | null>(null)
  useEffect(() => { let live = true; loadHelp(lang).then(x => { if (live) setText(x) }); return () => { live = false } }, [lang])
  return text
}

export function Help({ id }: { id: string }) {
  const { go } = useStore()
  const [query, setQuery] = useState('')
  const text = useHelpText(), topics = text?.topics ?? []
  const topic = topics.find(x => x.id === id)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = topics.filter(x => words.every(w => `${x.title} ${x.group} ${x.body.join(' ')}`.toLowerCase().includes(w)))
  if (topic) return <><header><h1>{topic.title}</h1><button onClick={() => go('help')}>{t("All topics")}</button></header>{topic.body.map(p => <p key={p}>{p}</p>)}</>
  return <>
    <header><h1>{t("Help")}</h1><button onClick={() => go('settings')}>{t("Back")}</button></header>
    <input type="search" aria-label={t("Search help")} placeholder={t("Search help")} value={query} onChange={e => setQuery(e.target.value)} />
    {text && !found.length && <p className="empty">{t("No topic matches. Try another word.")}</p>}
    {[...new Set(found.map(x => x.group))].map(g => <section key={g}><h2>{g}</h2><ul className="list">{found.filter(x => x.group === g).map(x => <li key={x.id}><button onClick={() => go(`help/${x.id}`)}>{x.title}</button></li>)}</ul></section>)}
  </>
}

export function Feedback() {
  const { go } = useStore()
  const [kind, setKind] = useState('Problem'), [text, setText] = useState(''), [note, setNote] = useState('')
  const message = `Paperkite feedback: ${kind}\n\n${text}\n\nBrowser: ${navigator.userAgent}`
  const send = async () => { if (navigator.share) await navigator.share({ text: message }).catch(() => {}); else download('paperkite-feedback.txt', new Blob([message]), 'text/plain') }
  return <>
    <header><h1>{t("Send feedback")}</h1><button onClick={() => go('settings')}>{t("Back")}</button></header>
    <p>{t("Nothing is sent automatically. Share or copy your message to whoever supports your copy of Paperkite.")}</p>
    <label>{t("About")}<select value={kind} onChange={e => setKind(e.target.value)}><option>{t("Problem")}</option><option>{t("Idea")}</option><option>{t("Question")}</option></select></label>
    <label>{t("Message")}<textarea rows={8} value={text} onChange={e => setText(e.target.value)} /></label>
    <div className="actions"><button className="primary" disabled={!text.trim()} onClick={send}>{t("Share message")}</button>
      <button disabled={!text.trim()} onClick={() => navigator.clipboard.writeText(message).then(() => setNote(t("Copied.")), () => setNote(t("Could not copy.")))}>{t("Copy message")}</button></div>
    <p role="status">{note}</p>
  </>
}

export function Legal({ page }: { page: string }) {
  const { go } = useStore()
  const text = useHelpText()
  const title = page === 'privacy' ? 'Privacy' : page === 'terms' ? 'Terms of use' : 'Licenses'
  return <>
    <header><h1>{t(title)}</h1><button onClick={() => go('settings')}>{t("Back")}</button></header>
    {page === 'licenses' ? <><p>{t("Paperkite is licensed under Apache-2.0. It includes:")}</p><ul>{LICENSES.map(([name, license]) => <li key={name}>{name}: {license}</li>)}</ul></>
      : ((page === 'privacy' ? text?.privacy : text?.terms) ?? []).map(p => <p key={p}>{p}</p>)}
  </>
}
