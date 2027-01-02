import { t } from './i18n'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { cardGuide, covered, framing, ID_SIZES, idAspect, quality, signature, splitBook, startAuto, step, tallQuad, type IdSize, type Mode, type Quality } from './core/capture'
import { detectQuad, type Quad } from './core/geometry'
import type { Page } from './core/library'
import { uniqueName } from './core/naming'
import { importImage, toBlob } from './render'
import { newDoc, patchDoc, useStore } from './store'
import { ImportButton, Preview } from './ui'

export type Draft = { pages: Page[]; mode: Mode; docId: string; folderId?: string; idSize: IdSize; portrait: boolean; name?: string; turned?: boolean }
export type CameraSettings = { auto: boolean; grid: boolean }

/** Where a scan was asked for: an existing document, a folder, or a mode from Tools. */
type Target = { docId: string; folderId: string; mode: '' | Mode }
const scanRoute = (d: Draft) => d.docId ? `scan/${d.docId}` : d.folderId ? `scan//${d.folderId}` : 'scan'

export function Scan(target: Target) {
  const { state, change, go } = useStore()
  const { docId, folderId, mode } = target, old = state.draft
  const elsewhere = !!old && !!(docId || folderId || mode) && (old.docId !== docId || (old.folderId ?? '') !== folderId || (!!mode && old.mode !== mode))
  // never add a new scan's pages to an unfinished one without asking
  if (old && elsewhere && old.pages.length) {
    const name = state.docs.find(d => d.id === old.docId)?.name ?? state.folders.find(f => f.id === old.folderId)?.name
    return <>
      <header><h1>{t("Scan")}</h1></header>
      <p role="alert">{name ? t("You have an unfinished scan for {0}.", name) : t("You have an unfinished scan.")}</p>
      <div className="actions"><button className="primary" onClick={() => go(scanRoute(old))}>{t("Continue that scan")}</button>
        <button onClick={() => { if (confirm(t("Discard the pages in this scan?"))) change(s => ({ ...s, draft: null })) }}>{t("Discard it and start a new one")}</button></div>
    </>
  }
  return <Camera {...target} stale={elsewhere} />
}

/** Photograph a saved page again. Its filter, adjustments and marks stay. */
export function Retake({ docId, pageId }: { docId: string; pageId: string }) {
  return <Camera docId={docId} folderId="" mode="" stale replace={pageId} />
}

function Camera({ docId, folderId, mode, stale, replace }: Target & { stale: boolean; replace?: string }) {
  const { state, change, go } = useStore()
  const target = state.docs.find(d => d.id === docId && d.deletedAt === null)
  // adding to a document keeps the way it was first scanned
  const fresh: Draft = { pages: [], mode: mode || (target?.idCard ? 'id' : target?.book ? 'book' : 'document'), docId, folderId, idSize: target?.idCard?.size ?? 'id1', portrait: target?.idCard?.portrait ?? false }
  if (replace) fresh.mode = target?.idCard ? 'id' : 'document'
  const [own, setOwn] = useState<Draft>(fresh)
  const draft: Draft = replace ? own : state.draft && !stale ? state.draft : fresh
  const setDraft = (fn: (d: Draft) => Draft) => replace ? setOwn(fn) : change(s => ({ ...s, draft: fn(s.draft && !stale ? s.draft : draft) }))
  const adding = state.docs.find(d => d.id === draft.docId && d.deletedAt === null)
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }))
  const camera = state.settings.camera
  const setCamera = (patch: Partial<CameraSettings>) => change(s => ({ ...s, settings: { ...s.settings, camera: { ...s.settings.camera, ...patch } } }))

  const video = useRef<HTMLVideoElement>(null), track = useRef<MediaStreamTrack | null>(null)
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0)
  const [quad, setQuad] = useState<Quad | null>(null), [warn, setWarn] = useState<Quality>({ dark: false, blurry: false, glare: false })
  const [blocked, setBlocked] = useState(false)
  const [progress, setProgress] = useState(0), [ratio, setRatio] = useState(3 / 4)
  const [torch, setTorch] = useState<boolean | null>(null), [focus, setFocus] = useState<{ x: number; y: number } | null>(null)
  const [retake, setRetake] = useState<number | null>(null)
  const shooting = useRef(false), live = useRef({ auto: startAuto(), capture: async () => {}, on: camera.auto })
  const full = !replace && draft.mode === 'id' && draft.pages.length >= 2 && retake === null
  const swap = (page: Page) => {
    change(s => patchDoc(s, docId, { pages: s.docs.find(d => d.id === docId)!.pages.map(p => p.id === replace ? { ...page, id: p.id, filter: p.filter, adjust: p.adjust, marks: p.marks, aspect: p.aspect } : p) }))
    go(`page/${docId}/${replace}`)
  }

  const capture = async () => {
    const v = video.current
    if (shooting.current || full || !v?.videoWidth) return
    shooting.current = true
    try {
      const c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight })
      c.getContext('2d')!.drawImage(v, 0, 0)
      const page = await importImage(await toBlob(c, 0.95))
      let made = [page]
      if (draft.mode === 'book') made = splitBook(page.quad).map(q => ({ ...page, id: crypto.randomUUID(), quad: q }))
      // the first side decides which way up the card is, unless the person already said
      let portrait = draft.portrait
      if (draft.mode === 'id' && !replace && !draft.turned && !draft.pages.length && !page.needsReview) portrait = tallQuad(page.quad, v.videoWidth / v.videoHeight)
      if (draft.mode === 'id') made = [{ ...page, filter: 'original', aspect: idAspect(draft.idSize, portrait) }]
      if (replace) { navigator.vibrate?.(40); return swap(made[0]) }
      // a book capture replaces its own pair
      const count = draft.mode === 'book' ? 2 : 1
      setDraft(d => ({ ...d, portrait, pages: retake === null ? [...d.pages, ...made] : [...d.pages.slice(0, retake), ...made, ...d.pages.slice(retake + count)] }))
      setRetake(null)
      navigator.vibrate?.(40)
    } catch { setError(t("Could not save that photo. Free some space and try again.")) } finally { shooting.current = false }
  }
  live.current.capture = capture
  live.current.on = camera.auto

  useEffect(() => {
    let stream: MediaStream | null = null, running = true, timer = 0, awake: WakeLockSentinel | null = null
    // keep the screen on while the camera is open
    const stayAwake = () => { navigator.wakeLock?.request('screen').then(l => { if (running) awake = l; else l.release() }).catch(() => {}) }
    stayAwake()
    document.addEventListener('visibilitychange', stayAwake)
    const small = document.createElement('canvas'), x = small.getContext('2d', { willReadFrequently: true })!
    const frame = () => {
      const v = video.current
      if (v?.videoWidth) {
        const k = 240 / Math.max(v.videoWidth, v.videoHeight)
        small.width = v.videoWidth * k; small.height = v.videoHeight * k
        x.drawImage(v, 0, 0, small.width, small.height)
        const px = x.getImageData(0, 0, small.width, small.height).data
        const q = detectQuad(px, small.width, small.height), check = quality(px, small.width, small.height)
        const result = step(live.current.auto, q, signature(px, small.width, small.height), live.current.on && !check.dark && !check.blurry, performance.now())
        live.current.auto = result.auto
        setRatio(v.videoWidth / v.videoHeight); setQuad(q); setWarn(check); setProgress(result.progress); setBlocked(covered(px))
        if (result.fire) live.current.capture()
      }
      if (running) timer = window.setTimeout(frame, 180)
    }
    Promise.resolve().then(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1920 } } })).then(s => {
      stream = s
      if (!running) return s.getTracks().forEach(t => t.stop())
      setError(''); track.current = s.getVideoTracks()[0]
      setTorch((track.current.getCapabilities?.() as { torch?: boolean } | undefined)?.torch ? false : null)
      video.current!.srcObject = s; video.current!.play().catch(() => {}); frame()
    }).catch((e: Error) => setError(e?.name === 'NotAllowedError' ? t("Camera access is off. Allow it for this site in your browser settings, then try again. You can also import photos.") : t("No camera is available here. You can import photos instead.")))
    return () => { running = false; clearTimeout(timer); document.removeEventListener('visibilitychange', stayAwake); awake?.release().catch(() => {}); stream?.getTracks().forEach(t => t.stop()) }
  }, [attempt])

  const tap = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height
    setFocus({ x, y }); setTimeout(() => setFocus(null), 800)
    // supported by some phone browsers only
    track.current?.applyConstraints({ advanced: [{ pointsOfInterest: [{ x, y }] } as MediaTrackConstraintSet] }).catch(() => {})
  }
  const add = (pages: Page[]) => setDraft(d => {
    const cards = d.mode === 'id' ? pages.map(p => ({ ...p, filter: 'original' as const, aspect: idAspect(d.idSize, d.portrait) })) : pages
    return { ...d, pages: [...d.pages, ...cards] }
  })
  const finish = () => {
    const extra = draft.mode === 'id' ? { idCard: { size: draft.idSize, portrait: draft.portrait } } : draft.mode === 'book' ? { book: true } : {}
    const existing = state.docs.find(d => d.id === draft.docId && d.deletedAt === null)
    const named = draft.name?.trim()
    const folder = state.folders.some(f => f.id === draft.folderId) ? draft.folderId! : null
    const doc = existing ? { ...existing, ...extra, pages: [...existing.pages, ...draft.pages], updated: Date.now() } : { ...newDoc(state, draft.pages, folder), ...extra, ...(named ? { name: uniqueName(named, state.docs.map(d => d.name)) } : {}) }
    change(s => ({ ...s, draft: null, docs: existing ? s.docs.map(d => d.id === doc.id ? doc : d) : [...s.docs, doc] }))
    go(`doc/${doc.id}`)
  }
  const discard = () => { if (replace) return go(`page/${docId}/${replace}`)
    if (!draft.pages.length || confirm(t("Discard the pages in this scan?"))) { change(s => ({ ...s, draft: null })); go(draft.docId ? `doc/${draft.docId}` : draft.folderId ? `folder/${draft.folderId}` : '') } }

  const placed = quad ? framing(quad) : null
  const hint = full ? t('Both sides captured. Tap Done.') : error ? '' : blocked ? t('Something may be covering the lens.') : warn.dark ? t('Too dark. Add light or use the torch.') : warn.glare && draft.mode === 'id' ? t('Glare on the card. Tilt it slightly.')
    : !quad ? t('Place the page on a darker surface.') : placed === 'back' ? t('Move back so all four corners show.') : placed === 'closer' ? t('Move closer to the page.') : warn.blurry ? t('Hold steady or move closer.') : !camera.auto ? t('Ready. Tap Capture.') : progress > 0 ? t('Hold still…') : t('Ready.')
  const side = replace ? t('Retake') : draft.mode === 'id' ? (retake ?? draft.pages.length) === 0 ? t('Front side') : t('Back side') : draft.mode === 'book' ? t('Both facing pages') : t('Page {0}', (retake ?? draft.pages.length) + 1)

  return <>
    <header><h1>{t("Scan")}</h1><button onClick={discard}>{t("Cancel")}</button></header>
    {!replace && adding && <p>{t("Adding to {0}", adding.name)}</p>}
    {!replace && <div className="chips" aria-label={t("Scan mode")}>{([['document', 'Document'], ['id', 'ID card'], ['book', 'Book']] as const).map(([v, l]) => <button key={v} aria-pressed={draft.mode === v} disabled={draft.pages.length > 0 && draft.mode !== v} onClick={() => set({ mode: v })}>{t(l)}</button>)}</div>}
    {!replace && draft.mode === 'id' && draft.pages.length === 0 && <div className="row">
      <select aria-label={t("Card size")} value={draft.idSize} onChange={e => set({ idSize: e.target.value as IdSize })}>{Object.entries(ID_SIZES).map(([k, v]) => <option key={k} value={k}>{t(v.label)}</option>)}</select>
      <button aria-pressed={draft.portrait} onClick={() => set({ portrait: !draft.portrait, turned: true })}>{t("Portrait card")}</button></div>}
    {!replace && !adding && draft.pages.length === 0 && <label>{t("Name this scan (optional)")}<input value={draft.name ?? ''} onChange={e => set({ name: e.target.value })} /></label>}
    <div className="capture">
    {error ? <div><p role="alert">{error}</p><button onClick={() => setAttempt(attempt + 1)}>{t("Try camera again")}</button></div> :
      <div className="viewfinder" style={{ aspectRatio: ratio, maxWidth: `${55 * ratio}vh`, '--ratio': ratio } as CSSProperties} onPointerDown={tap}>
        <video ref={video} muted playsInline />
        <svg viewBox="0 0 1 1" preserveAspectRatio="none">
          {camera.grid && <path className="gridline" d="M.333 0V1M.667 0V1M0 .333H1M0 .667H1" />}
          {draft.mode === 'id' && !quad && !full && <rect className="guide" {...cardGuide(idAspect(draft.idSize, draft.portrait), ratio)} />}
          {quad && <polygon points={quad.map(p => `${p.x},${p.y}`).join(' ')} />}
          {quad && draft.mode === 'book' && (([left]) => <path className="gutter" d={`M${left[1].x} ${left[1].y}L${left[2].x} ${left[2].y}`} />)(splitBook(quad))}
        </svg>
        {focus && <span className="focus" style={{ left: `${focus.x * 100}%`, top: `${focus.y * 100}%` }} />}
      </div>}
    <div className="controls">
    <p role="status" className="hint">{!full && <b>{side}. </b>}{hint}</p>
    <progress aria-label={t("Auto capture countdown")} max={1} value={progress} style={{ visibility: progress > 0 ? 'visible' : 'hidden' }} />
    <div className="actions">
      <button className="primary" disabled={!!error || full} onClick={capture}>{t("Capture")}</button>
      <button aria-pressed={camera.auto} onClick={() => setCamera({ auto: !camera.auto })}>{t("Auto")}</button>
      <button aria-pressed={camera.grid} onClick={() => setCamera({ grid: !camera.grid })}>{t("Grid")}</button>
      {torch !== null && <button aria-pressed={torch} onClick={() => track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch))}>{t("Torch")}</button>}
      <ImportButton label={t("Import")} onPages={pages => replace ? swap(pages[0]) : add(pages)} />
    </div>
    {draft.pages.length > 0 && <>
      <ol className="strip">{draft.pages.map((p, i) => <li key={p.id}>
        <span className="thumb"><Preview page={p} size={160} alt={t("Captured page {0}", i + 1)} /></span>
        <button aria-pressed={retake === i} aria-label={t("Retake page {0}", i + 1)} onClick={() => setRetake(retake === i ? null : draft.mode === 'book' ? i - (i % 2) : i)}>{t("Retake")}</button>
        <button aria-label={t("Remove page {0}", i + 1)} onClick={() => { set({ pages: draft.pages.filter(x => x.id !== p.id) }); setRetake(null) }}>{t("Remove")}</button></li>)}</ol>
      <button className="primary" onClick={finish}>{draft.pages.length === 1 ? t("Done (1 page)") : t("Done ({0} pages)", draft.pages.length)}</button></>}
    </div>
    </div>
  </>
}
