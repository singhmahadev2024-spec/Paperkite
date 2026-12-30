import { t } from './i18n'
import { useEffect, useRef, useState } from 'react'
import { prepareZXingModule, readBarcodes, writeBarcode } from 'zxing-wasm/full'
import wasm from 'zxing-wasm/full/zxing_full.wasm?url'
import { buildQr, parseQr, vcard, type QrData } from './core/qr'
import { useStore } from './store'
import { download, goBack } from './ui'

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => path.endsWith('.wasm') ? wasm : prefix + path } })

export type QrEntry = { id: string; raw: string; format: string; from: 'scanned' | 'created'; at: number }

function Result({ data, raw }: { data: QrData; raw: string }) {
  const [note, setNote] = useState(''), f = data.fields
  const copy = (value: string) => navigator.clipboard.writeText(value).then(() => setNote(t("Copied.")), () => setNote(t("Could not copy.")))
  const title = { link: 'Link', upi: 'UPI payment', wifi: 'Wi-Fi network', contact: 'Contact', email: 'Email', phone: 'Phone number', text: 'Text' }[data.kind]
  return <section className="card" aria-label={t("Result")}>
    <h2>{t(title)}</h2>
    {data.kind === 'link' && <><p><b>{f.domain}</b></p>{f.insecure && <p role="alert">{t("This link is not encrypted (http). Open it only if you trust it.")}</p>}<a className="button primary" href={f.url} target="_blank" rel="noopener noreferrer">{t("Open link")}</a></>}
    {data.kind === 'upi' && <><p>{f.payee}<br />{f.id}{f.amount && <><br />{t("Amount: ₹{0}", f.amount)}</>}</p><p>{t("Check the payee before you pay. Paperkite never pays for you.")}</p><a className="button primary" href={f.url}>{t("Open UPI app")}</a></>}
    {data.kind === 'wifi' && <><p>{f.network}</p><button className="primary" onClick={() => copy(f.password)} disabled={!f.password}>{t("Copy password")}</button></>}
    {data.kind === 'contact' && <><p>{f.name}<br />{f.phone}<br />{f.email}</p><button className="primary" onClick={() => download(`${f.name || 'contact'}.vcf`, new Blob([f.card || vcard(f.name, f.phone, f.email)]), 'text/vcard')}>{t("Save contact")}</button>{f.phone && <a className="button" href={`tel:${f.phone}`}>{t("Call")}</a>}</>}
    {data.kind === 'email' && <><p>{f.address}</p><a className="button primary" href={f.url}>{t("Write email")}</a></>}
    {data.kind === 'phone' && <><p>{f.number}</p><a className="button primary" href={f.url}>{t("Call")}</a></>}
    <pre className="text">{raw}</pre>
    <button onClick={() => copy(raw)}>{t("Copy raw content")}</button><p role="status">{note}</p>
  </section>
}

async function decode(source: CanvasImageSource, w: number, h: number) {
  const k = Math.min(1, 1600 / Math.max(w, h))
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) }), x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(source, 0, 0, c.width, c.height)
  const [found] = await readBarcodes(x.getImageData(0, 0, c.width, c.height), { tryHarder: true, maxNumberOfSymbols: 1 })
  return found?.text ? { raw: found.text, format: String(found.format) } : null
}

function Scan({ onFound }: { onFound: (raw: string, format: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0), [torch, setTorch] = useState<boolean | null>(null)
  const [found, setFound] = useState<string | null>(null), [note, setNote] = useState('')
  const track = useRef<MediaStreamTrack | null>(null)
  const report = (raw: string, format: string) => { setFound(raw); onFound(raw, format) }
  useEffect(() => {
    if (found !== null) return
    let stream: MediaStream | null = null, live = true, timer = 0
    const loop = async () => {
      const v = video.current
      if (live && v && v.videoWidth) {
        const hit = await decode(v, v.videoWidth, v.videoHeight).catch(() => null)
        if (live && hit) return report(hit.raw, hit.format)
      }
      if (live) timer = window.setTimeout(loop, 250)
    }
    Promise.resolve().then(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })).then(s => {
      stream = s
      if (!live) return s.getTracks().forEach(t => t.stop())
      setError(''); track.current = s.getVideoTracks()[0]
      setTorch((track.current.getCapabilities?.() as { torch?: boolean } | undefined)?.torch ? false : null)
      video.current!.srcObject = s; video.current!.play().catch(() => {}); loop()
    }).catch(() => setError(t("The camera is not available. Allow camera access in your browser, or use a photo.")))
    return () => { live = false; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()) }
  }, [attempt, found === null])
  return <>
    {found === null && <>{error ? <><p role="alert">{error}</p><button onClick={() => setAttempt(attempt + 1)}>{t("Try camera again")}</button></> : <video ref={video} className="camera" muted playsInline />}</>}
    <div className="actions">
      {torch !== null && found === null && <button aria-pressed={torch} onClick={() => track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch))}>{t("Torch")}</button>}
      <label className="button">{t("From photo")}<input type="file" accept="image/*" className="sr-only" onChange={async e => {
        const file = e.target.files?.[0]; e.target.value = ''
        if (!file) return
        try {
          const image = await createImageBitmap(file), hit = await decode(image, image.width, image.height)
          setNote(hit ? '' : t("No code found in that photo. Try a sharper, closer one."))
          if (hit) report(hit.raw, hit.format)
        } catch { setNote(t("Could not read that image. Try JPEG or PNG.")) }
      }} /></label>
      {found !== null && <button onClick={() => setFound(null)}>{t("Scan another")}</button>}
    </div>
    <p role="status">{note}</p>
    {found !== null && <Result data={parseQr(found)} raw={found} />}
  </>
}

const KINDS = { link: ['url'], text: ['text'], wifi: ['network', 'password'], upi: ['id', 'payee', 'amount'], contact: ['name', 'phone', 'email'] } as const
const LABELS: Record<string, string> = { url: 'Web address', text: 'Text', network: 'Network name', password: 'Password', id: 'UPI ID', payee: 'Payee name', amount: 'Amount (optional)', name: 'Name', phone: 'Phone', email: 'Email' }
const INK = { Black: '#111111', Navy: '#14225c', Teal: '#0f5f58', Plum: '#5b1a5e' }

async function qrCanvas(raw: string, ink: string, caption: string) {
  const { symbol, error } = await writeBarcode(raw, { format: 'QRCode' })
  if (error) throw new Error(error)
  const cells = symbol.width + 8, cell = Math.floor(1024 / cells), pad = Math.floor((1024 - cell * symbol.width) / 2)
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: caption ? 1100 : 1024 }), x = c.getContext('2d')!
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = ink
  for (let r = 0; r < symbol.height; r++) for (let q = 0; q < symbol.width; q++) if (symbol.data[r * symbol.width + q] < 128) x.fillRect(pad + q * cell, pad + r * cell, cell, cell)
  x.font = '600 44px system-ui, sans-serif'; x.textAlign = 'center'
  if (caption) x.fillText(caption, 512, 1050, 960)
  return c
}

function Create({ onMade }: { onMade: (raw: string) => void }) {
  const [kind, setKind] = useState<keyof typeof KINDS>('link'), [fields, setFields] = useState<Record<string, string>>({})
  const [caption, setCaption] = useState(''), [ink, setInk] = useState<keyof typeof INK>('Black')
  const [image, setImage] = useState(''), [error, setError] = useState('')
  const raw = buildQr(kind, fields)
  useEffect(() => {
    let live = true
    setImage(''); setError('')
    if (raw) qrCanvas(raw, INK[ink], caption).then(c => { if (live) setImage(c.toDataURL()) }).catch(() => { if (live) setError(t("That is too long for a QR code. Shorten it.")) })
    return () => { live = false }
  }, [raw, ink, caption])
  const save = async (share: boolean) => {
    const file = new File([await (await fetch(image)).blob()], 'qr-code.png', { type: 'image/png' })
    onMade(raw!)
    if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {}); else download(file.name, file)
  }
  return <>
    <div className="chips" aria-label={t("Code type")}>{([['link', 'Link'], ['text', 'Text'], ['wifi', 'Wi-Fi'], ['upi', 'UPI'], ['contact', 'Contact']] as const).map(([v, l]) => <button key={v} aria-pressed={kind === v} onClick={() => { setKind(v); setFields({}) }}>{t(l)}</button>)}</div>
    {KINDS[kind].map(k => <label key={k}>{t(LABELS[k])}<input type={k === 'password' ? 'password' : 'text'} value={fields[k] ?? ''} onChange={e => setFields({ ...fields, [k]: e.target.value })} /></label>)}
    <label>{t("Caption (optional)")}<input value={caption} onChange={e => setCaption(e.target.value)} /></label>
    <div className="chips" aria-label={t("Code colour")}>{(Object.keys(INK) as (keyof typeof INK)[]).map(i => <button key={i} aria-pressed={ink === i} onClick={() => setInk(i)}>{t(i)}</button>)}</div>
    {error && <p role="alert">{error}</p>}
    {image ? <img className="qr" src={image} alt={t("Your QR code")} /> : !error && <p className="empty">{t("Fill in the fields to see your code.")}</p>}
    <div className="actions"><button className="primary" disabled={!image} onClick={() => save(false)}>{t("Save image")}</button><button disabled={!image} onClick={() => save(true)}>{t("Share code")}</button></div>
  </>
}

export function Qr() {
  const { state, change, go } = useStore()
  const [tab, setTab] = useState<'scan' | 'create' | 'history'>('scan')
  const [query, setQuery] = useState(''), [from, setFrom] = useState<'all' | 'scanned' | 'created'>('all'), [open, setOpen] = useState<QrEntry | null>(null)
  const add = (raw: string, format: string, source: QrEntry['from']) => change(s => ({ ...s, qr: [{ id: crypto.randomUUID(), raw, format, from: source, at: Date.now() }, ...s.qr.filter(e => e.raw !== raw || e.from !== source)].slice(0, 200) }))
  const list = state.qr.filter(e => (from === 'all' || e.from === from) && e.raw.toLowerCase().includes(query.toLowerCase()))
  return <>
    <header><h1>{t("QR & barcode")}</h1><button onClick={() => goBack(go, 'tools')}>{t("Back")}</button></header>
    <div className="chips">{([['scan', 'Scan'], ['create', 'Create'], ['history', 'History']] as const).map(([v, l]) => <button key={v} aria-pressed={tab === v} onClick={() => { setTab(v); setOpen(null) }}>{t(l)}</button>)}</div>
    {tab === 'scan' && <Scan onFound={(raw, format) => add(raw, format, 'scanned')} />}
    {tab === 'create' && <Create onMade={raw => add(raw, 'QRCode', 'created')} />}
    {tab === 'history' && (open ? <><button onClick={() => setOpen(null)}>{t("Back to history")}</button><Result data={parseQr(open.raw)} raw={open.raw} /></> : <>
      <input type="search" aria-label={t("Search history")} placeholder={t("Search history")} value={query} onChange={e => setQuery(e.target.value)} />
      <div className="chips">{(['all', 'scanned', 'created'] as const).map(v => <button key={v} aria-pressed={from === v} onClick={() => setFrom(v)}>{t(v[0].toUpperCase() + v.slice(1))}</button>)}</div>
      {!list.length && <p className="empty">{t("No codes here yet.")}</p>}
      <ul className="list">{list.map(e => <li key={e.id}><button onClick={() => setOpen(e)}><span><b>{e.raw.slice(0, 60)}</b><small>{t(e.from)} · {new Date(e.at).toLocaleString()}</small></span></button></li>)}</ul>
      {state.qr.length > 0 && <button onClick={() => { if (confirm(t("Clear all code history?"))) change(s => ({ ...s, qr: [] })) }}>{t("Clear history")}</button>}
    </>)}
  </>
}
