import type { Adjust, FilterId } from './filters'
import type { Quad } from './geometry'
import type { IdSize } from './capture'
import type { Mark } from '../marks'
import type { PageText } from './search'

export type Page = { id: string; imageId: string; quad: Quad; turns: number; filter: FilterId; adjust: Adjust; needsReview: boolean; marks?: Mark[]; text?: PageText; aspect?: number }
export type Doc = { id: string; name: string; folderId: string | null; tags: string[]; pages: Page[]; created: number; updated: number; deletedAt: number | null; idCard?: { size: IdSize; portrait: boolean }; book?: boolean }
export type Folder = { id: string; name: string; created: number }

export const SORTS = [
  ['updated-desc', 'Recently updated'], ['updated-asc', 'Oldest update'], ['created-desc', 'Newest'],
  ['created-asc', 'Oldest'], ['name-asc', 'Name A to Z'], ['name-desc', 'Name Z to A'],
] as const
export type Sort = (typeof SORTS)[number][0]

export function sortDocs(docs: Doc[], sort: Sort) {
  const [key, dir] = sort.split('-') as ['name' | 'created' | 'updated', 'asc' | 'desc']
  const out = [...docs].sort((a, b) => key === 'name' ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) : a[key] - b[key])
  return dir === 'desc' ? out.reverse() : out
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function matches(doc: Doc, query: string) {
  const hay = fold([doc.name, ...doc.tags].join(' '))
  return fold(query).split(/\s+/).filter(Boolean).every(term =>
    term.startsWith('-') && term.length > 1 ? !hay.includes(term.slice(1)) : hay.includes(term))
}

/** cuts are gap positions: 1 means between the first and second page. */
export function splitPages<T>(pages: T[], cuts: number[]) {
  const at = [0, ...[...new Set(cuts)].filter(c => c > 0 && c < pages.length).sort((a, b) => a - b), pages.length]
  return at.slice(1).map((end, i) => pages.slice(at[i], end))
}

export const TRASH_DAYS = 30
export const expired = (doc: Doc, now: number) => doc.deletedAt !== null && now - doc.deletedAt > TRASH_DAYS * 864e5

export function move<T>(list: T[], from: number, to: number) {
  const out = [...list]
  out.splice(to, 0, ...out.splice(from, 1))
  return out
}
