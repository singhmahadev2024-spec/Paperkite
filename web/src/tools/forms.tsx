import { t } from '../i18n'
import { useEffect, useState, type ReactNode } from 'react'
import { PDFDocument } from '@cantoo/pdf-lib'
import { textImage, pngBytes } from '../marks'
import { drawPdfPage, openPdf } from '../pdfview'
import { everyN, merge, parseRanges, protect, split, unlock, watermark, type WatermarkOptions } from '../pdftools'
import { toBlob } from '../render'
import { useStore } from '../store'
import { Done, Thumb, type Output, type Source } from './shared'

type Props = { files: Source[] }
const pdfOut = (name: string, bytes: Uint8Array): Output => ({ name, bytes, type: 'application/pdf' })
type Result = { outputs: Output[]; summary: string; password?: string }

/** Shared frame: options with one primary action, then the Done screen. */
function Frame({ action, disabled, run, children }: { action: string; disabled?: boolean; run: () => Promise<Result>; children?: ReactNode }) {
  const { busy } = useStore()
  const [result, setResult] = useState<Result | null>(null)
  if (result) return <Done {...result} onAgain={() => setResult(null)} />
  return <>{children}<div className="actions"><button className="primary" disabled={disabled} onClick={() => busy(action, async () => setResult(await run()))}>{action}</button></div></>
}

const Locked = ({ file }: { file: Source }) => <p role="alert">{t("{0} is password protected. Remove the password with the Password tool first.", file.name)}</p>
const size = (n: number) => n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`

export function Merge({ files }: Props) {
  const [name, setName] = useState('Merged')
  const locked = files.find(f => f.locked)
  if (locked) return <Locked file={locked} />
  const total = files.reduce((n, f) => n + f.pages, 0)
  return <Frame action={t("Merge PDFs")} disabled={files.length < 2} run={async () => ({ outputs: [pdfOut(name || 'Merged', await merge(files.map(f => f.bytes)))], summary: t('Merged {0} files, {1} pages.', files.length, total) })}>
    <ol>{files.map((f, i) => <li key={i}>{t("{0}: {1} pages", f.name, f.pages)}</li>)}</ol>
    {files.length < 2 && <p>{t("Choose at least two files.")}</p>}
    <p>{t("{0} pages in total", total)}</p><label>{t("Output name")}<input value={name} onChange={e => setName(e.target.value)} /></label>
  </Frame>
}

export function Split({ files: [file] }: Props) {
  const [mode, setMode] = useState<'custom' | 'every' | 'extract'>('custom')
  const [text, setText] = useState('1'), [n, setN] = useState(1)
  const [joined, setJoined] = useState(false), [perPage, setPerPage] = useState(false), [rest, setRest] = useState(false)
  if (file.locked) return <Locked file={file} />
  const ranges = parseRanges(text, file.pages), all = Array.from({ length: file.pages }, (_, i) => i + 1)
  let groups = mode === 'every' ? everyN(file.pages, n) : ranges ?? []
  if (mode === 'custom' && joined && groups.length) groups = [groups.flat()]
  if (mode === 'extract' && ranges) {
    const chosen = [...new Set(ranges.flat())], others = all.filter(p => !chosen.includes(p))
    groups = [...(perPage ? chosen.map(p => [p]) : [chosen]), ...(rest && others.length ? [others] : [])]
  }
  const included = new Set(groups.flat())
  return <Frame action={t("Split PDF")} disabled={!groups.length} run={async () => ({ outputs: (await split(file.bytes, groups)).map((b, i) => pdfOut(`${file.name} part ${i + 1}`, b)), summary: groups.length === 1 ? t('Made 1 file.') : t('Made {0} files.', groups.length) })}>
    <p>{t("{0}: {1} pages", file.name, file.pages)}</p>
    <div className="chips">{([['custom', 'Custom ranges'], ['every', 'Every N pages'], ['extract', 'Extract']] as const).map(([v, l]) => <button key={v} aria-pressed={mode === v} onClick={() => setMode(v)}>{t(l)}</button>)}</div>
    {mode === 'every' ? <label>{t("Pages in each part")}<input type="number" min={1} max={file.pages} value={n} onChange={e => setN(Math.max(1, Number(e.target.value)))} /></label>
      : <label>{t("Pages, for example 1-3, 6-8")}<input value={text} onChange={e => setText(e.target.value)} /></label>}
    {mode !== 'every' && !ranges && <p role="alert">{t("Use numbers from 1 to {0}.", file.pages)}</p>}
    {mode === 'custom' && <label className="check"><input type="checkbox" checked={joined} onChange={e => setJoined(e.target.checked)} />{" "}{t("Merge the ranges into one PDF")}</label>}
    {mode === 'extract' && <><label className="check"><input type="checkbox" checked={perPage} onChange={e => setPerPage(e.target.checked)} />{" "}{t("One PDF per page")}</label>
      <label className="check"><input type="checkbox" checked={rest} onChange={e => setRest(e.target.checked)} />{" "}{t("Also save the other pages")}</label></>}
    <p>{t("Parts:")}{" "}{groups.map(g => g.join(', ')).join(' | ') || t("none")}</p>
    <div className="chips" aria-label={t("Pages included")}>{all.slice(0, 200).map(p => <button key={p} aria-pressed={included.has(p)} onClick={() => { setMode(m => m === 'every' ? 'custom' : m); setText(t => mode !== 'every' && parseRanges(t, file.pages) ? `${t}, ${p}` : String(p)) }}>{p}</button>)}</div>
  </Frame>
}

const QUALITY = { high: ['High', 2200, 0.85], balanced: ['Balanced', 1600, 0.7], smallest: ['Smallest', 1100, 0.5] } as const

export function Compress({ files: [file] }: Props) {
  const [quality, setQuality] = useState<keyof typeof QUALITY>('balanced')
  if (file.locked) return <Locked file={file} />
  return <Frame action={t("Compress PDF")} run={async () => {
    const [label, side, q] = QUALITY[quality]
    const pdf = await openPdf(file.bytes)
    const out = await PDFDocument.create()
    for (let i = 1; i <= pdf.numPages; i++) {
      const view = (await pdf.getPage(i)).getViewport({ scale: 1 })
      const jpg = await out.embedJpg(await (await toBlob(await drawPdfPage(pdf, i, side), q)).arrayBuffer())
      out.addPage([view.width, view.height]).drawImage(jpg, { x: 0, y: 0, width: view.width, height: view.height })
    }
    await pdf.loadingTask.destroy()
    const bytes = await out.save(), change = Math.round((1 - bytes.length / file.bytes.length) * 100)
    return { outputs: [pdfOut(`${file.name} compressed`, bytes)], summary: t('{0} quality: {1} to {2}, {3}.', t(label), size(file.bytes.length), size(bytes.length), change > 0 ? t('{0}% smaller', change) : t('not smaller, so keep the original or try Smallest')) }
  }}>
    <p>{file.name}: {size(file.bytes.length)}</p>
    <label>{t("Quality")}<select value={quality} onChange={e => setQuality(e.target.value as keyof typeof QUALITY)}>{Object.entries(QUALITY).map(([k, v]) => <option key={k} value={k}>{t(v[0])}</option>)}</select></label>
    <p>{t("Pages are saved as pictures, so text in the result cannot be selected or searched.")}</p>
  </Frame>
}

export function Password({ files: [file] }: Props) {
  const [password, setPassword] = useState(''), [again, setAgain] = useState(''), [restrict, setRestrict] = useState(false)
  const strength = [password.length >= 8, /[A-Z]/.test(password) && /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password), password.length >= 14].filter(Boolean).length
  if (file.locked) return <Frame key="remove" action={t("Remove password")} disabled={!password} run={async () => ({ outputs: [pdfOut(`${file.name} unlocked`, await unlock(file.bytes, password))], summary: t('Password removed.') })}>
    <label>{t("Current password")}<input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label><p>{t("A wrong password makes this step fail.")}</p></Frame>
  return <Frame key="add" action={t("Add password")} disabled={!password || password !== again} run={async () => ({ outputs: [pdfOut(`${file.name} protected`, await protect(file.bytes, password, restrict))], password, summary: restrict ? t('Protected with AES-256, editing restricted.') : t('Protected with AES-256.') })}>
    <label>{t("New password")}<input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
    <label>{t("Strength: {0}", t(['very weak', 'weak', 'fair', 'good', 'strong', 'very strong'][strength]))}<meter min={0} max={5} low={2} high={4} optimum={5} value={strength} /></label>
    <label>{t("Type it again")}<input type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></label>
    {again && <p role="status">{again === password ? t("Passwords match.") : t("Passwords do not match yet.")}</p>}
    <label className="check"><input type="checkbox" checked={restrict} onChange={e => setRestrict(e.target.checked)} />{" "}{t("Restrict editing")}</label>
  </Frame>
}

const COLORS = { Grey: '#666666', Red: '#c3202c', Blue: '#1550d8', Teal: '#0f766e' }

export function Watermark({ files: [file] }: Props) {
  const [text, setText] = useState('CONFIDENTIAL'), [date, setDate] = useState(false), [color, setColor] = useState<keyof typeof COLORS>('Grey')
  const [o, setO] = useState<WatermarkOptions>({ tiled: true, diagonal: true, size: 40, opacity: 30, firstOnly: false })
  const [preview, setPreview] = useState<Uint8Array | null>(null)
  const set = (p: Partial<WatermarkOptions>) => setO({ ...o, ...p })
  const apply = async (bytes: Uint8Array) => watermark(bytes, await pngBytes(textImage(date ? `${text} ${new Date().toLocaleDateString()}` : text, COLORS[color])), o)
  useEffect(() => {
    if (file.locked || !text.trim()) return
    let live = true
    const timer = setTimeout(() => split(file.bytes, [[1]]).then(([first]) => apply(first)).then(b => { if (live) setPreview(b) }).catch(() => {}), 200)
    return () => { live = false; clearTimeout(timer) }
  }, [file, text, date, color, o])
  if (file.locked) return <Locked file={file} />
  return <Frame action={t("Add watermark")} disabled={!text.trim()} run={async () => ({ outputs: [pdfOut(`${file.name} watermarked`, await apply(file.bytes))], summary: o.firstOnly ? t('Watermarked the first page.') : t('Watermarked all pages.') })}>
    <div className="preview">{preview && <Thumb bytes={preview} size={700} />}</div>
    <div className="chips">{['CONFIDENTIAL', 'DRAFT', 'COPY', 'For KYC use only'].map(p => <button key={p} aria-pressed={text === p} onClick={() => setText(p)}>{p}</button>)}</div>
    <label>{t("Text")}<input value={text} onChange={e => setText(e.target.value)} /></label>
    <label className="check"><input type="checkbox" checked={date} onChange={e => setDate(e.target.checked)} />{" "}{t("Add today's date")}</label>
    <label className="check"><input type="checkbox" checked={o.tiled} onChange={e => set({ tiled: e.target.checked })} />{" "}{t("Tiled")}</label>
    <label className="check"><input type="checkbox" checked={o.diagonal} onChange={e => set({ diagonal: e.target.checked })} />{" "}{t("Diagonal")}</label>
    <label className="check"><input type="checkbox" checked={o.firstOnly} onChange={e => set({ firstOnly: e.target.checked })} />{" "}{t("First page only")}</label>
    <label>{t("Size: {0}%", o.size)}<input type="range" min={10} max={90} value={o.size} onChange={e => set({ size: Number(e.target.value) })} /></label>
    <label>{t("Opacity: {0}%", o.opacity)}<input type="range" min={5} max={100} value={o.opacity} onChange={e => set({ opacity: Number(e.target.value) })} /></label>
    <div className="chips">{(Object.keys(COLORS) as (keyof typeof COLORS)[]).map(c => <button key={c} aria-pressed={color === c} onClick={() => setColor(c)}>{t(c)}</button>)}</div>
  </Frame>
}

export function ToImages({ files: [file] }: Props) {
  const [text, setText] = useState(`1-${file.pages}`), [type, setType] = useState<'image/jpeg' | 'image/png'>('image/jpeg'), [side, setSide] = useState(1240)
  if (file.locked) return <Locked file={file} />
  const pages = parseRanges(text, file.pages)?.flat()
  return <Frame action={t("Make images")} disabled={!pages} run={async () => {
    const pdf = await openPdf(file.bytes), outputs: Output[] = []
    for (const n of pages!) {
      const canvas = await drawPdfPage(pdf, n, side)
      const blob = await new Promise<Blob>((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error()), type, 0.92))
      outputs.push({ name: `${file.name} page ${n}`, bytes: new Uint8Array(await blob.arrayBuffer()), type })
    }
    await pdf.loadingTask.destroy()
    return { outputs, summary: t('Made {0} images, {1} px on the long side.', outputs.length, side) }
  }}>
    <label>{t("Pages")}<input value={text} onChange={e => setText(e.target.value)} /></label>
    {!pages && <p role="alert">{t("Use numbers from 1 to {0}.", file.pages)}</p>}
    <label>{t("Format")}<select value={type} onChange={e => setType(e.target.value as typeof type)}><option value="image/jpeg">{t("JPG")}</option><option value="image/png">{t("PNG")}</option></select></label>
    <label>{t("Size")}<select value={side} onChange={e => setSide(Number(e.target.value))}><option value={1240}>{t("Sharing (1240 px)")}</option><option value={2480}>{t("Print (2480 px)")}</option></select></label>
  </Frame>
}
