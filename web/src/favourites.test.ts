import { describe, expect, it } from 'vitest'
import { dailyTip, favourites, TIPS } from './core/favourites'
import { TOPICS } from './help'

describe('home extras', () => {
  it('moves used tools to the front', () => expect(favourites({ 'tool/split': 3, qr: 1 }).map(f => f[0])).toEqual(['tool/split', 'qr', 'tool/sign', 'tool/merge']))
  it('changes the tip daily', () => expect(dailyTip(864e5)).toBe(TIPS[1]))
  it('has unique help topics with content', () => {
    expect(new Set(TOPICS.map(t => t.id)).size).toBe(TOPICS.length)
    expect(TOPICS.every(t => t.body.length)).toBe(true)
  })
})
