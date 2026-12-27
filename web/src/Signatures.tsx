import { t } from './i18n'
import { useRef, useState, type PointerEvent } from 'react'
import { bitmap, extractInk, INKS, markImage, type Ink } from './marks'
import { useStore } from './store'
import { download } from './ui'

export function Signatures() {
  const { state, change, go } = useStore()
  const pad = useRef<HTMLCanvasElement>(null)
  const [initials, setInitials] = useState(false), [note, setNote] = useState(''), [ink, setInk] = useState<Ink>('navy')
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, box = c.getBoundingClientRect()
    return [(e.clientX - box.left) * c.width / box.width, (e.clientY - box.top) * c.height / box.height] as const
  }
  const clear = () => pad.current!.getContext('2d')!.clearRect(0, 0, pad.current!.width, pad.current!.height)
  const add = (png: string | null) => {
    if (!png) return setNote(t("No ink found. Draw a mark, or use a photo with dark ink on light paper."))
    change(s => ({ ...s, signatures: [...s.signatures, { id: crypto.randomUUID(), png, initials, first: !s.signatures.length }] }))
    setNote(t("Saved.")); clear()
  }
  const tinted = (png: string) => markImage({ id: '', page: 0, kind: 'signature', x: 0, y: 0, w: 0, h: 0, value: png, ink })
  const copy = () => Object.assign(document.createElement('canvas'), { width: pad.current!.width, height: pad.current!.height })
  return <>
    <header><h1>{t("Your signatures")}</h1><button onClick={() => history.back()}>{t("Back")}</button></header>
    <canvas ref={pad} className="pad" width={900} height={360} aria-label={t("Signature pad")}
      onPointerDown={e => { const x = e.currentTarget.getContext('2d')!; e.currentTarget.setPointerCapture(e.pointerId); x.lineWidth = 7; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#000'; x.beginPath(); x.moveTo(...at(e)) }}
      onPointerMove={e => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const x = e.currentTarget.getContext('2d')!; x.lineTo(...at(e)); x.stroke() }} />
    <label className="check"><input type="checkbox" checked={initials} onChange={e => setInitials(e.target.checked)} />{" "}{t("These are initials")}</label>
    <div className="actions">
      <button className="primary" onClick={() => { const c = copy(); c.getContext('2d')!.drawImage(pad.current!, 0, 0); add(extractInk(c)) }}>{t("Save drawing")}</button>
      <button onClick={clear}>{t("Clear pad")}</button>
      <label className="button">{t("Import photo")}<input type="file" accept="image/*" className="sr-only" onChange={async e => {
        const file = e.target.files?.[0]; e.target.value = ''
        if (!file) return
        try {
          const url = URL.createObjectURL(file), image = await bitmap(url)
          URL.revokeObjectURL(url)
          const k = Math.min(1, 1200 / Math.max(image.width, image.height))
          const c = Object.assign(document.createElement('canvas'), { width: image.width * k, height: image.height * k })
          c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height)
          add(extractInk(c))
        } catch { setNote(t("Could not read that image. Try JPEG or PNG.")) }
      }} /></label>
    </div>
    <p role="status">{note}</p>
    <div className="chips" aria-label={t("Ink for saved copies")}>{(Object.keys(INKS) as Ink[]).map(i => <button key={i} aria-pressed={ink === i} onClick={() => setInk(i)}>{t(i)}</button>)}</div>
    <ul className="list">{state.signatures.map(s => <li key={s.id} className="row">
      <span className="paper"><img src={s.png} alt={s.initials ? t("Saved initials") : t("Saved signature")} /></span>{s.first && <b>{t("Used first")}</b>}
      <button onClick={() => change(x => ({ ...x, signatures: x.signatures.map(y => ({ ...y, first: y.id === s.id })) }))}>{t("Use first")}</button>
      <button onClick={async () => (await tinted(s.png)).toBlob(b => b && download('signature.png', b))}>{t("Save PNG")}</button>
      <button onClick={async () => (await tinted(s.png)).toBlob(async b => {
        if (!b) return
        const file = new File([b], 'signature.png', { type: 'image/png' })
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {}); else download(file.name, b)
      })}>{t("Share")}</button>
      <button onClick={() => { if (confirm(t("Delete this signature?"))) change(x => ({ ...x, signatures: x.signatures.filter(y => y.id !== s.id) })) }}>{t("Delete")}</button>
    </li>)}</ul>
    <button onClick={() => go('tool/sign')}>{t("Sign a PDF")}</button>
  </>
}
