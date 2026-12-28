import { t } from './i18n'
import { useEffect, useState } from 'react'
import { fold, highlight, plainText, textKey } from './core/search'
import { renderPage, toBlob } from './render'
import { patchDoc, useStore } from './store'
import { download } from './ui'

export function PageText({ docId, pageId }: { docId: string; pageId: string }) {
  const { state, change, go } = useStore()
  const [view, setView] = useState<'text' | 'page'>('text'), [editing, setEditing] = useState<string | null>(null)
  const [find, setFind] = useState(''), [picked, setPicked] = useState(''), [note, setNote] = useState(''), [url, setUrl] = useState('')
  const doc = state.docs.find(d => d.id === docId), index = doc?.pages.findIndex(p => p.id === pageId) ?? -1, page = doc?.pages[index]
  useEffect(() => { if (page && view === 'page') renderPage({ ...page, marks: [] }, 1400).then(c => toBlob(c)).then(b => setUrl(URL.createObjectURL(b))) }, [pageId, view])
  if (!doc || !page) return <p className="empty">{t("This page is gone.")}{" "}<button onClick={() => go('')}>{t("Go home")}</button></p>
  const ready = page.text?.key === textKey(page, state.settings.ocr), text = plainText(page.text)
  const update = (patch: NonNullable<typeof page.text> | undefined) => change(s => patchDoc(s, docId, { pages: s.docs.find(d => d.id === docId)!.pages.map(p => p.id === pageId ? { ...p, text: patch } : p) }))
  const matching = find.trim() ? doc.pages.map((p, i) => fold(plainText(p.text)).includes(fold(find.trim())) ? i : -1).filter(i => i >= 0) : []
  const jump = (step: 1 | -1) => {
    const order = step > 0 ? matching : [...matching].reverse()
    const next = order.find(i => step > 0 ? i > index : i < index) ?? order[0]
    if (next !== undefined) go(`text/${docId}/${doc.pages[next].id}`)
  }
  const share = async () => { if (navigator.share) await navigator.share({ text }).catch(() => {}); else download(`${doc.name}.txt`, new Blob([text]), 'text/plain') }
  return <>
    <header><h1>{t("Extracted text")}</h1><button onClick={() => go(`page/${docId}/${pageId}`)}>{t("Back")}</button></header>
    <div className="row"><button disabled={!index} onClick={() => go(`text/${docId}/${doc.pages[index - 1].id}`)}>{t("Previous page")}</button><b>{t("Page {0} of {1}", index + 1, doc.pages.length)}</b><button disabled={index === doc.pages.length - 1} onClick={() => go(`text/${docId}/${doc.pages[index + 1].id}`)}>{t("Next page")}</button></div>
    <div className="chips"><button aria-pressed={view === 'text'} onClick={() => setView('text')}>{t("Text")}</button><button aria-pressed={view === 'page'} onClick={() => setView('page')}>{t("On page")}</button></div>
    <div className="row"><input type="search" aria-label={t("Find in document")} placeholder={t("Find in document")} value={find} onChange={e => setFind(e.target.value)} />
      <button disabled={!matching.length} onClick={() => jump(-1)}>{t("Previous match")}</button><button disabled={!matching.length} onClick={() => jump(1)}>{t("Next match")}</button></div>
    {find.trim() && <p role="status">{matching.length ? t("Found on page {0}", matching.map(i => i + 1).join(', ')) : t("Not found.")}</p>}
    {!ready ? <p role="status">{t("Reading this page…")}</p> : page.text?.failed ? <p role="alert">{t("Could not read this page. Try Read again.")}</p> : editing !== null ? <>
      <label>{t("Text")}<textarea rows={14} value={editing} onChange={e => setEditing(e.target.value)} /></label>
      <div className="row"><button className="primary" onClick={() => { update({ ...page.text!, edited: editing }); setEditing(null) }}>{t("Save changes")}</button><button onClick={() => setEditing(null)}>{t("Discard changes")}</button></div>
    </> : view === 'text' ? (text ? <pre className="text">{highlight(text, find).map((r, i) => r.hit ? <mark key={i}>{r.s}</mark> : r.s)}</pre> : <p className="empty">{t("No text found on this page.")}</p>)
      : <><div className="crop">{url && <img src={url} alt={t("Page {0}", index + 1)} />}
        {page.text!.words.map((w, i) => <button key={i} className="word" aria-label={w.t} title={w.t} aria-pressed={!!find.trim() && fold(w.t).includes(fold(find.trim()))} style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%` }} onClick={() => setPicked(w.t)} />)}</div>
        <p role="status">{picked || t("Tap a box to see its word.")}</p></>}
    {ready && editing === null && <div className="actions">
      <button className="primary" disabled={!text} onClick={() => navigator.clipboard.writeText(text).then(() => setNote(t("Copied.")), () => setNote(t("Could not copy. Select the text and copy it.")))}>{t("Copy text")}</button>
      <button disabled={!text} onClick={share}>{t("Share text")}</button>
      {doc.pages.length > 1 && <button onClick={() => navigator.clipboard.writeText(doc.pages.map(p => plainText(p.text)).filter(Boolean).join('\n\n')).then(
        () => setNote(doc.pages.every(p => p.text) ? t("Copied.") : t("Copied. Some pages are not read yet.")), () => setNote(t("Could not copy. Select the text and copy it.")))}>{t("Copy all pages")}</button>}
      <button onClick={() => setEditing(text)}>{t("Edit text")}</button>
      <button onClick={() => update(undefined)}>{t("Read again")}</button>
    </div>}
    <p role="status">{note}</p>
  </>
}
