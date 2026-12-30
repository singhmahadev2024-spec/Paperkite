import { t } from './i18n'
import { useEffect, useState } from 'react'
import { MarksEditor } from './MarksEditor'
import { renderPage } from './render'
import { patchDoc, useStore } from './store'

/** Sign a scanned page in place. Marks stay editable. */
export function SignPage({ docId, pageId }: { docId: string; pageId: string }) {
  const { state, change, go } = useStore()
  const doc = state.docs.find(d => d.id === docId), page = doc?.pages.find(p => p.id === pageId)
  const [view, setView] = useState<{ url: string; w: number; h: number } | null>(null)
  useEffect(() => { if (page) renderPage({ ...page, marks: [] }, 1200).then(c => setView({ url: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height })) }, [pageId])
  if (!doc || !page) return <p className="empty">{t("This page is gone.")}{" "}<button onClick={() => go('')}>{t("Go home")}</button></p>
  return <>
    <header><h1>{t("Sign page")}</h1><button onClick={() => go(`page/${docId}/${pageId}`)}>{t("Done")}</button></header>
    {doc.pages.length > 1 && !!page.marks?.length && <button onClick={() => {
      if (!confirm(t("Add these marks to every other page?"))) return
      change(s => patchDoc(s, docId, { pages: s.docs.find(d => d.id === docId)!.pages.map(p => p.id === pageId ? p : { ...p, marks: [...(p.marks ?? []), ...page.marks!.map(m => ({ ...m, id: crypto.randomUUID() }))] }) }))
    }}>{t("Put these on every page")}</button>}
    {view ? <MarksEditor background={view.url} page={0} size={view} marks={page.marks ?? []} onChange={marks => change(s => patchDoc(s, docId, { pages: s.docs.find(d => d.id === docId)!.pages.map(p => p.id === pageId ? { ...p, marks } : p) }))} /> : <p>{t("Loading page…")}</p>}
  </>
}
