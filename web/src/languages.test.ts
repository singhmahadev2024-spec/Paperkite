import { describe, expect, it } from 'vitest'
import { scriptOf, toggleLanguage } from './core/languages'
import { romanize } from './core/search'

describe('page languages', () => {
  it('spells Indic words in Latin letters', () => {
    expect(romanize('किराया')).toBe('kiraya')
    expect(romanize('ঘর')).toBe('ghar')
    expect(romanize('ઘર')).toBe('ghar')
    expect(romanize('ਘਰ')).toBe('ghar')
    expect(romanize('அம்மா')).toBe('amma')
    expect(romanize('ಮನೆ')).toBe('mane')
    expect(romanize('రసీదు')).toBe('rasidu')
    expect(romanize('ভালো')).toBe('bhalo')
    expect(romanize('rent 2026')).toBe('rent 2026')
  })
  it('finds the script of a word', () => {
    expect(scriptOf('rent')).toBeUndefined()
    expect(scriptOf('।வீடு')).toBe('tamil')
  })
  it('keeps at least one language on, in a fixed order', () => {
    expect(toggleLanguage('tam', 'eng')).toBe('eng+tam')
    expect(toggleLanguage('eng', 'eng')).toBe('eng')
  })
})
