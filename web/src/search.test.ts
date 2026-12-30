import { describe, expect, it } from 'vitest'
import type { Doc } from './core/library'
import { classify, didYouMean, highlight, parseQuery, plainText, romanize, search, suggestTitle , suggest } from './core/search'
import { buildQr, parseQr } from './core/qr'

const doc = (name: string, text = '', tags: string[] = []): Doc => ({
  id: name, name, folderId: null, tags, created: 0, updated: 0, deletedAt: null,
  pages: [{ id: 'p', imageId: 'i', quad: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], turns: 0, filter: 'auto', adjust: { intensity: 100, brightness: 0, contrast: 0, saturation: 0, sharpness: 0 }, needsReview: false, text: { key: 'k', words: [], edited: text } }],
})
const docs = [doc('Rent agreement', 'This agreement is between the landlord and the tenant'), doc('Café bill', 'Invoice total 450 rupees'), doc('landlord photo'), doc('किराया रसीद', 'मासिक किराया प्राप्त')]
const names = (q: string, scope?: 'names' | 'text') => search(docs, q, scope).map(h => h.doc.name)

describe('search', () => {
  it('parses phrases and exclusions', () => expect(parseQuery('rent "the Tenant" -bill')).toEqual({ terms: ['rent'], phrases: ['the tenant'], excluded: ['bill'] }))
  it('ranks page-text matches above name matches', () => expect(names('landlord')).toEqual(['Rent agreement', 'landlord photo']))
  it('matches prefixes, accents, phrases and typos in names', () => {
    expect(names('agree')).toEqual(['Rent agreement'])
    expect(names('cafe')).toEqual(['Café bill'])
    expect(names('"the tenant"')).toEqual(['Rent agreement'])
    expect(names('agreemnet', 'names')).toEqual(['Rent agreement'])
  })
  it('honours scope and exclusions', () => {
    expect(names('landlord', 'names')).toEqual(['landlord photo'])
    expect(names('landlord -tenant')).toEqual(['landlord photo'])
  })
  it('finds Hindi text typed in Latin letters', () => {
    expect(romanize('किराया')).toBe('kiraya')
    expect(names('kiraya')).toEqual(['किराया रसीद'])
  })
  it('gives page number, snippet and highlights', () => {
    const hit = search(docs, 'tenant')[0]
    expect(hit.page).toBe(0)
    expect(hit.snippet).toContain('tenant')
    expect(highlight('Café bill', 'cafe').filter(r => r.hit).map(r => r.s)).toEqual(['Café'])
  })
  it('suggests corrections', () => expect(didYouMean(docs, 'lanlord')).toBe('landlord'))
  it('classifies and titles', () => {
    expect(classify('TAX INVOICE GSTIN 09AAA')).toBe('Invoice')
    expect(suggestTitle('12\nElectricity Bill: May\nTotal')).toBe('Electricity Bill  May')
  })
  it('rebuilds lines from words', () => {
    const w = (t: string, line: number) => ({ t, line, x: 0, y: 0, w: 0, h: 0 })
    expect(plainText({ key: '', words: [w('a', 0), w('b', 0), w('c', 1)] })).toBe('a b\nc')
  })
})

describe('qr payloads', () => {
  it('round-trips Wi-Fi with separators in the password', () => {
    const raw = buildQr('wifi', { network: 'Home;5G', password: 'a:b;c\\d' })!
    expect(parseQr(raw).fields).toMatchObject({ network: 'Home;5G', password: 'a:b;c\\d', security: 'WPA' })
  })
  it('reads UPI, links and contacts', () => {
    expect(parseQr(buildQr('upi', { id: 'shop@okbank', payee: 'Tea Shop', amount: '20' })!).fields).toMatchObject({ id: 'shop@okbank', payee: 'Tea Shop', amount: '20' })
    expect(parseQr('http://example.com/x').fields).toMatchObject({ domain: 'example.com', insecure: 'yes' })
    expect(parseQr(buildQr('contact', { name: 'Asha', phone: '123' })!)).toMatchObject({ kind: 'contact', fields: { name: 'Asha', phone: '123' } })
  })
  it('rejects bad input and treats script links as text', () => {
    expect(buildQr('upi', { id: 'nope' })).toBeNull()
    expect(parseQr('javascript:alert(1)').kind).toBe('text')
  })
})

describe('either word and suggestions', () => {
  const doc = (id: string, name: string) => ({ id, name, folderId: null, tags: [], pages: [], created: 0, updated: 0, deletedAt: null })
  const docs = [doc('a', 'Electricity bill'), doc('b', 'Water receipt'), doc('c', 'Passport')]
  it('OR finds either side', () => {
    expect(search(docs, 'water OR passport').map(h => h.doc.id).sort()).toEqual(['b', 'c'])
    expect(search(docs, 'water or passport')).toEqual([])
    expect(search(docs, 'bill -electricity OR water').map(h => h.doc.id)).toEqual(['b'])
  })
  it('finishes the word being typed', () => {
    expect(suggest(docs, 'water rec')).toEqual(['water receipt'])
    expect(suggest(docs, 'pa')).toEqual(['passport'])
    expect(suggest(docs, 'p')).toEqual([])
  })
})
