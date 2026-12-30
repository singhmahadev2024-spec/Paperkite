import { t } from './i18n'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { inAndroid, saveNative } from './android'
import type { Page } from './core/library'
import { BUILT_IN_TEMPLATES, fillTemplate, uniqueName } from './core/naming'
import { renderPage, toBlob, importImage } from './render'
import { useStore } from './store'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} onClose={onClose} aria-label={title}>
    <header><h2>{title}</h2><button onClick={onClose}>{t("Close")}</button></header>{children}
  </dialog>
}

export function NameSheet({ title, initial, existing, hint, onSave, onClose }: { title: string; initial: string; existing: string[]; hint?: string | null; onSave: (name: string) => void; onClose: () => void }) {
  const { state } = useStore()
  const [value, setValue] = useState(initial), [n, setN] = useState(0)
  const templates = [state.settings.defaultTemplate, ...BUILT_IN_TEMPLATES, ...state.settings.templates]
  const taken = existing.some(e => e.toLowerCase() === value.trim().toLowerCase())
  return <Sheet title={title} onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); if (value.trim() && !taken) { onSave(value.trim()); onClose() } }}>
      <label>{t("Name")}<input autoFocus value={value} onFocus={e => e.target.select()} onChange={e => setValue(e.target.value)} /></label>
      {taken && <p role="alert">{t("That name is in use. Choose another.")}</p>}
      <div className="row">
        <button type="button" onClick={() => setValue('')}>{t("Clear name")}</button>
        {hint && <button type="button" onClick={() => setValue(uniqueName(hint, existing))}>{t("Use heading: {0}", hint)}</button>}
        <button type="button" onClick={() => { setValue(fillTemplate(templates[n % templates.length], new Date(), existing)); setN(n + 1) }}>{t("Suggest name")}</button>
        <button className="primary">{t("Save name")}</button>
      </div>
    </form>
  </Sheet>
}

export function Preview({ page, size, alt }: { page: Page; size: number; alt: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let live = true, made = ''
    const timer = setTimeout(async () => {
      const blob = await toBlob(await renderPage(page, size))
      if (live) setUrl(made = URL.createObjectURL(blob))
    }, 60)
    return () => { live = false; clearTimeout(timer); if (made) setTimeout(() => URL.revokeObjectURL(made), 1000) }
  }, [page, size])
  return url ? <img src={url} alt={alt} /> : <span className="shimmer" />
}

export function ImportButton({ label, className, onPages }: { label: string; className?: string; onPages: (pages: Page[]) => void }) {
  const { busy } = useStore()
  return <label className={`button ${className ?? ''}`}>{label}
    <input type="file" accept="image/*" multiple className="sr-only" onChange={e => {
      const all = [...(e.target.files ?? [])]
      e.target.value = ''
      if (!all.length) return
      busy(t("Importing images"), async () => {
        const pages: Page[] = [], failed: string[] = []
        for (const file of all.slice(0, 50)) {
          try { pages.push(await importImage(file)) } catch { failed.push(file.name) }
        }
        if (pages.length) onPages(pages)
        if (all.length > 50) alert(t("Only the first 50 images were imported."))
        if (failed.length) alert(t("Could not read: {0}. Try JPEG or PNG.", failed.join(', ')))
      })
    }} />
  </label>
}

export function download(name: string, bytes: Uint8Array | Blob, type = 'application/pdf') {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type })
  const safe = name.replace(/[\\/:*?"<>|]/g, ' ')
  if (inAndroid) return void saveNative(safe, blob)
  const url = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href: url, download: safe }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

/** Back to the screen this one was opened from, or to `fallback` when the app started here. */
export const goBack = (go: (to: string) => void, fallback: string) => history.length > 1 ? history.back() : go(fallback)
