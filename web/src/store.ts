import { createContext, useContext } from 'react'
import { fillTemplate } from './core/naming'
import { t } from './i18n'
import type { Doc, Page } from './core/library'
import type { State } from './db'

export type Store = {
  state: State
  change: (fn: (s: State) => State) => void
  go: (route: string) => void
  busy: (label: string, job: () => Promise<void>) => Promise<void>
}
export const StoreContext = createContext<Store>(null!)
export const useStore = () => useContext(StoreContext)

export const patchDoc = (s: State, id: string, patch: Partial<Doc>): State =>
  ({ ...s, docs: s.docs.map(d => d.id === id ? { ...d, ...patch, updated: Date.now() } : d) })

export const newDoc = (s: State, pages: Page[], folderId: string | null): Doc => ({
  id: crypto.randomUUID(), name: fillTemplate(s.settings.defaultTemplate === 'Scan {datetime}' ? t('Scan {datetime}') : s.settings.defaultTemplate, new Date(), s.docs.map(d => d.name)),
  folderId, tags: [], pages, created: Date.now(), updated: Date.now(), deletedAt: null,
})
