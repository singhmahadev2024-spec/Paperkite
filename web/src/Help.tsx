import { useState } from 'react'
import { LICENSES, PRIVACY, TERMS, TOPICS } from './help'
import { useStore } from './store'
import { download } from './ui'

export function Help({ id }: { id: string }) {
  const { go } = useStore()
  const [query, setQuery] = useState('')
  const topic = TOPICS.find(t => t.id === id)
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = TOPICS.filter(t => words.every(w => `${t.title} ${t.group} ${t.body.join(' ')}`.toLowerCase().includes(w)))
  if (topic) return <><header><h1>{topic.title}</h1><button onClick={() => go('help')}>All topics</button></header>{topic.body.map(p => <p key={p}>{p}</p>)}</>
  return <>
    <header><h1>Help</h1><button onClick={() => go('settings')}>Back</button></header>
    <input type="search" aria-label="Search help" placeholder="Search help" value={query} onChange={e => setQuery(e.target.value)} />
    {!found.length && <p className="empty">No topic matches. Try another word.</p>}
    {[...new Set(found.map(t => t.group))].map(g => <section key={g}><h2>{g}</h2><ul className="list">{found.filter(t => t.group === g).map(t => <li key={t.id}><button onClick={() => go(`help/${t.id}`)}>{t.title}</button></li>)}</ul></section>)}
  </>
}

export function Feedback() {
  const { go } = useStore()
  const [kind, setKind] = useState('Problem'), [text, setText] = useState(''), [note, setNote] = useState('')
  const message = `Paperkite feedback: ${kind}\n\n${text}\n\nBrowser: ${navigator.userAgent}`
  const send = async () => { if (navigator.share) await navigator.share({ text: message }).catch(() => {}); else download('paperkite-feedback.txt', new Blob([message]), 'text/plain') }
  return <>
    <header><h1>Send feedback</h1><button onClick={() => go('settings')}>Back</button></header>
    <p>Nothing is sent automatically. Share or copy your message to whoever supports your copy of Paperkite.</p>
    <label>About<select value={kind} onChange={e => setKind(e.target.value)}><option>Problem</option><option>Idea</option><option>Question</option></select></label>
    <label>Message<textarea rows={8} value={text} onChange={e => setText(e.target.value)} /></label>
    <div className="actions"><button className="primary" disabled={!text.trim()} onClick={send}>Share message</button>
      <button disabled={!text.trim()} onClick={() => navigator.clipboard.writeText(message).then(() => setNote('Copied.'), () => setNote('Could not copy.'))}>Copy message</button></div>
    <p role="status">{note}</p>
  </>
}

export function Legal({ page }: { page: string }) {
  const { go } = useStore()
  const title = page === 'privacy' ? 'Privacy' : page === 'terms' ? 'Terms of use' : 'Licenses'
  return <>
    <header><h1>{title}</h1><button onClick={() => go('settings')}>Back</button></header>
    {page === 'licenses' ? <><p>Paperkite is licensed under Apache-2.0. It includes:</p><ul>{LICENSES.map(([name, license]) => <li key={name}>{name}: {license}</li>)}</ul></>
      : (page === 'privacy' ? PRIVACY : TERMS).map(p => <p key={p}>{p}</p>)}
  </>
}
