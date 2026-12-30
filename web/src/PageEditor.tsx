import { t } from './i18n'
import { useEffect, useState, type PointerEvent } from 'react'
import { DEFAULT_ADJUST, FILTERS, type Adjust } from './core/filters'
import { fullQuad, rotateQuad, type Quad } from './core/geometry'
import type { Page } from './core/library'
import { Stage } from './Stage'
import { detect, source, toBlob } from './render'
import { patchDoc, useStore } from './store'
import { download, ImportButton, Preview } from './ui'
import { renderPage } from './render'

function Crop({ page, onDone }: { page: Page; onDone: (quad: Quad, turns: number) => void }) {
  const [quad, setQuad] = useState(page.quad), [turns, setTurns] = useState(page.turns)
  const [url, setUrl] = useState(''), [note, setNote] = useState('')
  useEffect(() => {
    let live = true
    source(page.imageId, turns, 1200).then(c => toBlob(c)).then(b => { if (live) setUrl(URL.createObjectURL(b)) })
    return () => { live = false }
  }, [page.imageId, turns])
  const drag = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    const clamp = (v: number) => Math.min(1, Math.max(0, v))
    setQuad(quad.map((p, k) => k === i ? { x: clamp((e.clientX - box.left) / box.width), y: clamp((e.clientY - box.top) / box.height) } : p) as Quad)
  }
  const rotate = (n: number) => { setQuad(rotateQuad(quad, n)); setTurns((turns + n + 4) % 4) }
  return <>
    <div className="crop">
      {url && <img src={url} alt={t("Page to crop")} draggable={false} />}
      <svg viewBox="0 0 1 1" preserveAspectRatio="none"><polygon points={quad.map(p => `${p.x},${p.y}`).join(' ')} /></svg>
      {quad.map((p, i) => <button key={i} className="handle" aria-label={t(['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner'][i])}
        style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={drag(i)} />)}
    </div>
    {note && <p role="status">{note}</p>}
    <div className="actions">
      <button onClick={async () => { const q = await detect(page.imageId, turns); if (q) setQuad(q); setNote(q ? t("Edges found.") : t("No edges found. Drag the corners.")) }}>{t("Detect edges")}</button>
      <button onClick={() => rotate(-1)}>{t("Rotate left")}</button><button onClick={() => rotate(1)}>{t("Rotate right")}</button>
      <button onClick={() => setQuad(fullQuad())}>{t("Reset crop")}</button>
      <button className="primary" onClick={() => onDone(quad, turns)}>{t("Apply crop")}</button>
    </div>
  </>
}

export function PageEditor({ docId, pageId }: { docId: string; pageId: string }) {
  const { state, change, go, busy } = useStore()
  const [cropping, setCropping] = useState(false), [compare, setCompare] = useState(false), [zoom, setZoom] = useState(1)
  const doc = state.docs.find(d => d.id === docId), index = doc?.pages.findIndex(p => p.id === pageId) ?? -1
  if (!doc || index < 0) return <p className="empty">{t("This page is gone.")}{" "}<button onClick={() => go('')}>{t("Go home")}</button></p>
  const page = doc.pages[index]
  const update = (patch: Partial<Page>) => change(s => patchDoc(s, docId, { pages: doc.pages.map(p => p.id === pageId ? { ...p, ...patch } : p) }))
  const shown = compare ? { ...page, adjust: { ...DEFAULT_ADJUST, intensity: page.adjust.intensity } } : page
  return <>
    <header><h1>{t("Page {0} of {1}", index + 1, doc.pages.length)}</h1><button onClick={() => go(`doc/${docId}`)}>{t("Done")}</button></header>
    {cropping ? <Crop page={page} onDone={(quad, turns) => { update({ quad, turns, needsReview: false }); setCropping(false) }} /> : <div className="two"><div>
      <Stage page={pageId} zoom={zoom} onZoom={setZoom} onSwipe={step => { const next = doc.pages[index + step]; if (next) go(`page/${docId}/${next.id}`) }}><Preview page={shown} size={zoom > 1 ? 2000 : 1100} alt={t("Page {0}", index + 1)} /></Stage>
      <div className="row">
        <button disabled={!index} onClick={() => go(`page/${docId}/${doc.pages[index - 1].id}`)}>{t("Previous page")}</button>
        <button aria-pressed={zoom > 1} onClick={() => setZoom(zoom > 1 ? 1 : 2)}>{t("Zoom")}</button>
        <button disabled={index === doc.pages.length - 1} onClick={() => go(`page/${docId}/${doc.pages[index + 1].id}`)}>{t("Next page")}</button>
      </div>
      </div><div>
      <div className="chips filters" role="group" aria-label={t("Filter")}>{FILTERS.map(([v, l]) => <button key={v} aria-pressed={page.filter === v} onClick={() => update({ filter: v })}><Preview page={{ ...page, filter: v }} size={120} alt="" /><span>{t(l)}</span></button>)}</div>
      <details><summary>{t("Adjust")}</summary>
        {(Object.keys(DEFAULT_ADJUST) as (keyof Adjust)[]).map(k => <label key={k}>{t(k[0].toUpperCase() + k.slice(1))}: {page.adjust[k]}
          <input type="range" min={k === 'intensity' || k === 'sharpness' ? 0 : -100} max={k === 'intensity' ? 150 : 100} value={page.adjust[k]} onChange={e => update({ adjust: { ...page.adjust, [k]: Number(e.target.value) } })} /></label>)}
        <button onPointerDown={() => setCompare(true)} onPointerUp={() => setCompare(false)} onPointerLeave={() => setCompare(false)}>{t("Hold to compare")}</button>
        <button onClick={() => update({ adjust: { ...DEFAULT_ADJUST } })}>{t("Reset adjustments")}</button>
      </details>
      <div className="actions">
        <button className="primary" onClick={() => setCropping(true)}>{t("Crop")}</button>
        <button onClick={() => go(`sign/${docId}/${pageId}`)}>{t("Sign")}</button>
        <button onClick={() => go(`text/${docId}/${pageId}`)}>{t("Text")}</button>
        <button onClick={() => change(s => patchDoc(s, docId, { pages: doc.pages.map(p => ({ ...p, filter: page.filter, adjust: { ...page.adjust } })) }))}>{t("Apply look to all pages")}</button>
        <button onClick={() => go(`retake/${docId}/${pageId}`)}>{t("Retake")}</button>
        <ImportButton label={t("Replace image")} onPages={([first]) => update({ ...first, id: pageId })} />
        <button onClick={() => busy(t("Saving the image"), async () => download(`${doc.name} page ${index + 1}.jpg`, await toBlob(await renderPage(page, 2480))))}>{t("Save image")}</button>
        <button onClick={() => busy(t("Saving the image"), async () => {
          const file = new File([await toBlob(await renderPage(page, 2480))], `${doc.name} page ${index + 1}.jpg`, { type: 'image/jpeg' })
          if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {})
          else download(file.name, file)
        })}>{t("Share page")}</button>
        <button onClick={() => { if (confirm(t("Delete this page?"))) { change(s => patchDoc(s, docId, { pages: doc.pages.filter(p => p.id !== pageId) })); go(`doc/${docId}`) } }}>{t("Delete page")}</button>
      </div>
    </div></div>}
  </>
}
