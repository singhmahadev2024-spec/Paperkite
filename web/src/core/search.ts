import type { Doc, Page } from './library'

export type Word = { t: string; x: number; y: number; w: number; h: number; line: number }
export type PageText = { key: string; words: Word[]; edited?: string; failed?: boolean }

export function plainText(text?: PageText) {
  if (!text) return ''
  if (text.edited !== undefined) return text.edited
  const lines: string[] = []
  for (const w of text.words) lines[w.line] = lines[w.line] ? `${lines[w.line]} ${w.t}` : w.t
  return lines.filter(Boolean).join('\n')
}

/** Changes whenever the page must be read again. */
export const textKey = (p: Page, langs: string) => `${p.imageId}|${p.turns}|${p.aspect ?? ''}|${p.quad.map(c => `${c.x.toFixed(3)},${c.y.toFixed(3)}`).join(';')}|${langs}`

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const VOWELS: Record<string, string> = { अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au' }
const SIGNS: Record<string, string> = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au' }
const CONSONANTS: Record<string, string> = Object.fromEntries('क:k ख:kh ग:g घ:gh ङ:n च:ch छ:chh ज:j झ:jh ञ:n ट:t ठ:th ड:d ढ:dh ण:n त:t थ:th द:d ध:dh न:n प:p फ:ph ब:b भ:bh म:m य:y र:r ल:l व:v श:sh ष:sh स:s ह:h'.split(' ').map(p => p.split(':')))

/** Devanagari to casual Latin spelling, so "kiraya" finds किराया. */
export function romanize(s: string) {
  const chars = [...s.normalize('NFD').replace(/\u093c/g, '')]
  let out = ''
  chars.forEach((c, i) => {
    if (c in CONSONANTS) {
      const next = chars[i + 1]
      const atEnd = !next || !/[\u0900-\u097f]/.test(next)
      out += CONSONANTS[c] + (next in SIGNS || next === '\u094d' || atEnd ? '' : 'a')
    } else out += VOWELS[c] ?? SIGNS[c] ?? (c === 'ं' || c === 'ँ' ? 'n' : c === 'ः' ? 'h' : c === '\u094d' ? '' : c)
  })
  return out
}

export type Query = { terms: string[]; phrases: string[]; excluded: string[] }

export function parseQuery(input: string): Query {
  const q: Query = { terms: [], phrases: [], excluded: [] }
  for (const m of input.matchAll(/(-?)"([^"]+)"|(\S+)/g)) {
    if (m[2]) (m[1] ? q.excluded : q.phrases).push(fold(m[2]))
    else if (m[3].startsWith('-') && m[3].length > 1) q.excluded.push(fold(m[3].slice(1)))
    else q.terms.push(fold(m[3]))
  }
  return q
}

export function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i), before: number[] = []
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    before = prev; prev = row
  }
  return prev[b.length]
}

const words = (s: string): string[] => s.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
const allowed = (term: string) => term.length >= 8 ? 2 : term.length >= 4 ? 1 : 0

export const KINDS = ['Invoice', 'Receipt', 'ID card', 'Contract', 'Letter', 'Certificate', 'Other'] as const
export type Kind = (typeof KINDS)[number]
const RULES: [Kind, RegExp][] = [
  ['ID card', /aadhaar|passport|driving licen[cs]e|identity card|date of birth|permanent account number/],
  ['Invoice', /invoice|bill to|gstin|amount due/],
  ['Receipt', /receipt|cashier|subtotal|change due|thank you for (shopping|your)/],
  ['Contract', /agreement|hereinafter|the parties|terms and conditions|lessee|tenant/],
  ['Certificate', /certificate|certify that|awarded to/],
  ['Letter', /dear (sir|madam|\w+)|yours (sincerely|faithfully)/],
]
export function classify(text: string): Kind {
  const t = fold(text)
  return RULES.find(([, rule]) => rule.test(t))?.[0] ?? 'Other'
}

export const docText = (d: Doc) => d.pages.map(p => plainText(p.text)).join('\n')

/** First line that looks like a heading. */
export function suggestTitle(text: string) {
  const line = text.split('\n').map(l => l.trim()).find(l => (l.match(/\p{L}/gu)?.length ?? 0) >= 4)
  return line ? line.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60).trim() : null
}

export type Scope = 'everywhere' | 'names' | 'text'
export type Hit = { doc: Doc; score: number; page: number | null; snippet: string }

/** Where a term matches, in folded text. Latin spellings also match Devanagari words. */
function findIn(haystack: string, roman: string, term: string) {
  const starts = (s: string) => words(s).filter(w => w.startsWith(term)).length
  return starts(haystack) || (roman !== haystack ? starts(roman) : 0)
}

export function search(docs: Doc[], input: string, scope: Scope = 'everywhere'): Hit[] {
  const q = parseQuery(input)
  if (!q.terms.length && !q.phrases.length && !q.excluded.length) return []
  const indexed = docs.map(doc => {
    const names = fold([doc.name, ...doc.tags].join(' ')), pages = doc.pages.map(p => fold(plainText(p.text)))
    return { doc, names, pages, romanNames: romanize(names), romanPages: pages.map(romanize) }
  })
  const average = indexed.reduce((n, d) => n + words(d.pages.join(' ')).length, 0) / Math.max(1, indexed.length)
  const frequency = new Map(q.terms.map(t => [t, indexed.filter(d => findIn(d.pages.join(' '), d.romanPages.join(' '), t)).length]))
  const hits: Hit[] = []
  for (const d of indexed) {
    const useNames = scope !== 'text', useText = scope !== 'names'
    const everything = `${useNames ? d.names : ''} ${useText ? d.pages.join(' ') : ''}`
    if (q.excluded.some(x => everything.includes(x) || `${romanize(everything)}`.includes(x))) continue
    const length = words(d.pages.join(' ')).length
    let score = 0, inText = false
    const ok = q.terms.every(term => {
      let found = false
      if (useNames) {
        const exact = findIn(d.names, d.romanNames, term)
        const near = !exact && allowed(term) > 0 && words(d.names).some(w => distance(term, w) <= allowed(term))
        if (exact || near) { found = true; score += exact ? 3 : 1 }
      }
      if (useText) {
        const tf = findIn(d.pages.join(' '), d.romanPages.join(' '), term)
        if (tf) {
          const idf = Math.log(1 + (indexed.length - frequency.get(term)! + 0.5) / (frequency.get(term)! + 0.5))
          score += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * length / Math.max(1, average)))
          found = inText = true
        }
      }
      return found
    }) && q.phrases.every(phrase => {
      const inName = useNames && d.names.includes(phrase), body = useText && d.pages.some(p => p.replace(/\s+/g, ' ').includes(phrase))
      if (body) inText = true
      if (inName || body) score += 4
      return inName || body
    })
    if (!ok) continue
    const wanted = [...q.phrases, ...q.terms]
    let page: number | null = null, best = 0
    if (useText) d.pages.forEach((p, i) => {
      const n = wanted.filter(t => p.includes(t) || d.romanPages[i].includes(t)).length
      if (n > best) { best = n; page = i }
    })
    let snippet = ''
    if (page !== null) {
      const raw = plainText(d.doc.pages[page].text).replace(/\s+/g, ' ')
      const at = Math.max(0, Math.min(...wanted.map(t => fold(raw).indexOf(t)).filter(i => i >= 0), raw.length))
      const from = at >= raw.length ? 0 : Math.max(0, at - 40)
      snippet = `${from ? '…' : ''}${raw.slice(from, from + 120)}${from + 120 < raw.length ? '…' : ''}`
    }
    hits.push({ doc: d.doc, score: score + (inText ? 1000 : 0), page, snippet })
  }
  return hits.sort((a, b) => b.score - a.score || b.doc.updated - a.doc.updated)
}

/** Split text into plain and highlighted runs. */
export function highlight(text: string, input: string): { s: string; hit: boolean }[] {
  const q = parseQuery(input), chars = [...text]
  // fold each character on its own so positions stay aligned
  const folded = chars.map(c => fold(c)[0] ?? ' ').join('')
  const mark = new Array(chars.length).fill(false)
  for (const t of [...q.terms, ...q.phrases]) for (let i = folded.indexOf(t); t && i >= 0; i = folded.indexOf(t, i + 1)) mark.fill(true, i, i + t.length)
  const out: { s: string; hit: boolean }[] = []
  chars.forEach((c, i) => { const last = out[out.length - 1]; if (last && last.hit === mark[i]) last.s += c; else out.push({ s: c, hit: mark[i] }) })
  return out
}

/** "Did you mean": swap unknown words for the closest word that exists in the library. */
export function didYouMean(docs: Doc[], input: string) {
  const vocabulary = new Set(docs.flatMap(d => words(fold([d.name, ...d.tags, docText(d)].join(' ')))))
  let changed = false
  const out = parseQuery(input).terms.map(term => {
    if (term.length < 3 || [...vocabulary].some(w => w.startsWith(term))) return term
    let best = term, score = 3
    for (const w of vocabulary) { const d = distance(term, w); if (d < score) { score = d; best = w } }
    if (best !== term) changed = true
    return best
  })
  return changed ? out.join(' ') : null
}
