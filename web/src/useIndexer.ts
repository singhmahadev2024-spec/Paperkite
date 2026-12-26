import { useEffect, useRef } from 'react'
import { textKey, type PageText } from './core/search'
import type { State } from './db'
import { readPage } from './ocr'

export const pending = (state: State) => state.docs.filter(d => d.deletedAt === null).flatMap(d => d.pages.filter(p => p.text?.key !== textKey(p, state.settings.ocr)).map(p => ({ docId: d.id, page: p })))

/** Reads one page at a time in the background. */
export function useIndexer(state: State | null, change: (fn: (s: State) => State) => void) {
  const running = useRef(false)
  useEffect(() => {
    if (!state || running.current) return
    const next = pending(state)[0]
    if (!next) return
    running.current = true
    const langs = state.settings.ocr, key = textKey(next.page, langs)
    readPage(next.page, langs)
      .catch((): PageText => ({ key, words: [], failed: true }))
      .then(result => {
        running.current = false
        change(s => ({ ...s, docs: s.docs.map(d => d.id !== next.docId ? d : {
          ...d, pages: d.pages.map(p => {
            if (p.id !== next.page.id) return p
            // corrections stay unless the picture itself was replaced
            const edited = p.text?.key.startsWith(`${p.imageId}|`) ? p.text.edited : undefined
            return { ...p, text: { ...result, edited } }
          }),
        }) }))
      })
  }, [state, change])
}
