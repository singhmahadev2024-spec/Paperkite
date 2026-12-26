export type QrKind = 'link' | 'upi' | 'wifi' | 'contact' | 'email' | 'phone' | 'text'
export type QrData = { kind: QrKind; fields: Record<string, string> }

const escape = (s: string) => s.replace(/([\\;,:"])/g, '\\$1')
const unescape = (s: string) => s.replace(/\\(.)/g, '$1')
/** Read KEY:value; pairs that may contain escaped separators. */
const pairs = (body: string) => Object.fromEntries((body.match(/(?:\\.|[^;])+/g) ?? []).map(p => {
  const i = p.indexOf(':')
  return [p.slice(0, i).toUpperCase(), unescape(p.slice(i + 1))]
}))

export function parseQr(raw: string): QrData {
  const text = raw.trim()
  const make = (kind: QrKind, fields: Record<string, string>): QrData => ({ kind, fields })
  if (/^https?:\/\/\S+$/i.test(text)) {
    try { const url = new URL(text); return make('link', { url: text, domain: url.hostname, insecure: url.protocol === 'http:' ? 'yes' : '' }) } catch { return make('text', { text: raw }) }
  }
  if (/^upi:\/\/pay\?/i.test(text)) {
    const p = new URLSearchParams(text.slice(text.indexOf('?') + 1))
    return make('upi', { payee: p.get('pn') ?? '', id: p.get('pa') ?? '', amount: p.get('am') ?? '', url: text })
  }
  if (/^WIFI:/i.test(text)) { const f = pairs(text.slice(5)); return make('wifi', { network: f.S ?? '', password: f.P ?? '', security: f.T ?? 'nopass' }) }
  if (/^BEGIN:VCARD/i.test(text)) {
    const line = (key: string) => new RegExp(`^${key}[^:\\n]*:(.*)$`, 'im').exec(text)?.[1].trim() ?? ''
    return make('contact', { name: line('FN') || line('N').replaceAll(';', ' ').trim(), phone: line('TEL'), email: line('EMAIL'), card: text })
  }
  if (/^MECARD:/i.test(text)) { const f = pairs(text.slice(7)); return make('contact', { name: (f.N ?? '').replace(',', ' '), phone: f.TEL ?? '', email: f.EMAIL ?? '', card: '' }) }
  if (/^mailto:/i.test(text)) return make('email', { address: text.slice(7).split('?')[0], url: text })
  if (/^tel:/i.test(text)) return make('phone', { number: text.slice(4), url: text })
  return make('text', { text: raw })
}

export function vcard(name: string, phone: string, email: string) {
  return ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`, phone && `TEL:${phone}`, email && `EMAIL:${email}`, 'END:VCARD'].filter(Boolean).join('\n')
}

export function buildQr(kind: 'link' | 'text' | 'wifi' | 'upi' | 'contact', f: Record<string, string>): string | null {
  const v = (k: string) => (f[k] ?? '').trim()
  if (kind === 'link') return v('url') ? (/^[a-z]+:\/\//i.test(v('url')) ? v('url') : `https://${v('url')}`) : null
  if (kind === 'text') return v('text') || null
  if (kind === 'wifi') return v('network') ? `WIFI:T:${f.password ? 'WPA' : 'nopass'};S:${escape(v('network'))};P:${escape(f.password ?? '')};;` : null
  if (kind === 'upi') {
    if (!/^[\w.-]+@[\w.-]+$/.test(v('id')) || (v('amount') && !(Number(v('amount')) > 0))) return null
    const p = [`pa=${v('id')}`, v('payee') && `pn=${encodeURIComponent(v('payee'))}`, v('amount') && `am=${v('amount')}`, 'cu=INR']
    return `upi://pay?${p.filter(Boolean).join('&')}`
  }
  return v('name') ? vcard(v('name'), v('phone'), v('email')) : null
}
