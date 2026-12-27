import { t } from './i18n'
import { useEffect, useState, type PointerEvent } from 'react'
import { INKS, markImage, markSize, type Ink, type Mark, type MarkKind } from './marks'
import { useStore } from './store'

function MarkView({ mark }: { mark: Mark }) {
  const [url, setUrl] = useState('')
  useEffect(() => { markImage(mark).then(c => setUrl(c.toDataURL())) }, [mark.kind, mark.value, mark.ink])
  return url ? <img src={url} alt="" draggable={false} /> : null
}

/** Place marks on one page. background is an image URL of that page. */
export function MarksEditor({ background, page, size, marks, onChange }: { background: string; page: number; size: { w: number; h: number }; marks: Mark[]; onChange: (marks: Mark[]) => void }) {
  const { state, go } = useStore()
  const [picked, setPicked] = useState(''), [ink, setInk] = useState<Ink>('navy')
  const current = marks.find(m => m.id === picked && m.page === page)
  const patch = (id: string, p: Partial<Mark>) => onChange(marks.map(m => m.id === id ? { ...m, ...p } : m))
  const add = async (kind: MarkKind, value: string) => {
    const mark: Mark = { id: crypto.randomUUID(), page, kind, value, ink, x: 0.35, y: 0.3 + (marks.filter(m => m.page === page).length % 8) * 0.07, w: 0, h: 0 }
    onChange([...marks, { ...mark, ...await markSize(mark, size.w, size.h) }])
    setPicked(mark.id)
  }
  const retype = async (value: string) => { if (current) patch(current.id, { value, ...await markSize({ ...current, value }, size.w, size.h) }) }
  const drag = (m: Mark) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    patch(m.id, { x: Math.min(1 - m.w, Math.max(0, m.x + e.movementX / box.width)), y: Math.min(1 - m.h, Math.max(0, m.y + e.movementY / box.height)) })
  }
  const scale = (k: number) => current && patch(current.id, { w: Math.min(1, current.w * k), h: Math.min(1, current.h * k) })
  const signatures = [...state.signatures].sort((a, b) => Number(b.first) - Number(a.first))
  return <>
    <div className="crop">
      <img src={background} alt={t("Page {0}", page + 1)} draggable={false} />
      {marks.filter(m => m.page === page).map(m => <button key={m.id} className="mark" aria-label={t("{0} mark", t(m.kind))} aria-pressed={m.id === picked}
        style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%`, height: `${m.h * 100}%` }}
        onPointerDown={e => { setPicked(m.id); e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={drag(m)}
        onKeyDown={e => { const d: Record<string, [number, number]> = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }; if (d[e.key]) { e.preventDefault(); patch(m.id, { x: m.x + d[e.key][0], y: m.y + d[e.key][1] }) } }}>
        <MarkView mark={m} /></button>)}
    </div>
    <div className="chips" role="group" aria-label={t("Add a mark")}>
      {signatures.map(s => <button key={s.id} className="signature" aria-label={s.initials ? t("Add initials") : t("Add signature")} onClick={() => add(s.initials ? 'initials' : 'signature', s.png)}><img src={s.png} alt="" /></button>)}
      <button onClick={() => add('text', 'Text')}>{t("Add text")}</button>
      <button onClick={() => add('date', new Date().toLocaleDateString())}>{t("Add date")}</button>
      <button onClick={() => add('checkbox', 'on')}>{t("Add checkbox")}</button>
      <button onClick={() => go('signatures')}>{t("My signatures")}</button>
    </div>
    <div className="chips" aria-label={t("Ink colour")}>{(Object.keys(INKS) as Ink[]).map(i => <button key={i} aria-pressed={(current?.ink ?? ink) === i} onClick={() => { setInk(i); if (current) patch(current.id, { ink: i }) }}>{t(i)}</button>)}</div>
    {current && <div className="row">
      {(current.kind === 'text' || current.kind === 'date') && <input aria-label={t("Mark text")} value={current.value} onChange={e => retype(e.target.value)} />}
      {current.kind === 'checkbox' && <button onClick={() => patch(current.id, { value: current.value === 'on' ? 'off' : 'on' })}>{t("Tick or untick")}</button>}
      <button onClick={() => scale(1 / 1.15)}>{t("Smaller")}</button><button onClick={() => scale(1.15)}>{t("Larger")}</button>
      <button onClick={() => { const copy = { ...current, id: crypto.randomUUID(), x: current.x + 0.03, y: current.y + 0.03 }; onChange([...marks, copy]); setPicked(copy.id) }}>{t("Duplicate")}</button>
      <button onClick={() => onChange(marks.filter(m => m.id !== current.id))}>{t("Delete mark")}</button>
    </div>}
  </>
}
