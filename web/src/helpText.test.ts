import { describe, expect, it } from 'vitest'
import { PRIVACY, TERMS, TOPICS } from './help'
import { loadHelp } from './helpText'
import { LANGUAGES } from './i18n'

describe('help in every language', () => {
  it.each(LANGUAGES.map(([code]) => code).filter(c => c !== 'en'))('%s is complete', async code => {
    const text = await loadHelp(code)
    expect(text.topics.map(x => x.id)).toEqual(TOPICS.map(x => x.id))
    expect(text.topics.map(x => x.body.length)).toEqual(TOPICS.map(x => x.body.length))
    expect(text.topics.map(x => x.title)).not.toEqual(TOPICS.map(x => x.title))
    expect(text.privacy).toHaveLength(PRIVACY.length)
    expect(text.terms).toHaveLength(TERMS.length)
  })
})
