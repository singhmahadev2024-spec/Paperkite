import type { Lang } from './i18n'
import { expired, type Doc, type Folder } from './core/library'
import type { Signature } from './marks'
import type { QrEntry } from './Qr'
import type { CameraSettings, Draft } from './Scan'

export type Settings = { theme: 'system' | 'light' | 'dark' | 'black'; templates: string[]; defaultTemplate: string; tags: string[]; ocr: string; camera: CameraSettings; onboarded: boolean; kit: boolean; tips: boolean; tipDay: number; side: number; grid: boolean; lang: Lang | 'system'; recentDocs: string[]; recentFolders: string[]; uses: Record<string, number> }
export type State = { docs: Doc[]; folders: Folder[]; settings: Settings; signatures: Signature[]; recent: string[]; qr: QrEntry[]; draft: Draft | null }
export const emptyState = (): State => ({ docs: [], folders: [], signatures: [], recent: [], qr: [], draft: null, settings: { theme: 'system', templates: [], defaultTemplate: 'Scan {datetime}', tags: [], ocr: 'eng', camera: { auto: true, grid: false }, onboarded: false, kit: true, tips: true, tipDay: 0, side: 200, grid: false, lang: 'system', recentDocs: [], recentFolders: [], uses: {} } })

let db: Promise<IDBDatabase> | null = null
const open = () => db ??= new Promise((resolve, reject) => {
  const req = indexedDB.open('paperkite', 1)
  req.onupgradeneeded = () => { req.result.createObjectStore('state'); req.result.createObjectStore('images') }
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})

async function run<T>(store: 'state' | 'images', mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await open()).transaction(store, mode)
  const req = op(tx.objectStore(store))
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

export async function loadState(): Promise<State> {
  const saved = await run<State | undefined>('state', 'readonly', s => s.get('main'))
  const state = { ...emptyState(), ...saved, settings: { ...emptyState().settings, ...saved?.settings } }
  return { ...state, docs: state.docs.filter(d => !expired(d, Date.now())) }
}
export const saveState = (state: State) => run('state', 'readwrite', s => s.put(state, 'main'))
export const putImage = (id: string, blob: Blob) => run('images', 'readwrite', s => s.put(blob, id))
export const getImage = (id: string) => run<Blob>('images', 'readonly', s => s.get(id))
export const clearImages = () => run('images', 'readwrite', s => s.clear())
/** Bytes taken by page photos: those in use, and those only in Recently deleted. */
export async function photoBytes(state: State) {
  const live = new Set([...state.docs.filter(d => d.deletedAt === null).flatMap(d => d.pages), ...state.draft?.pages ?? []].map(p => p.imageId))
  let used = 0, deleted = 0
  for (const key of await run<IDBValidKey[]>('images', 'readonly', s => s.getAllKeys())) {
    const size = (await getImage(String(key)))?.size ?? 0
    if (live.has(String(key))) used += size; else deleted += size
  }
  return { used, deleted }
}
/** Delete images that no document (including trashed ones) refers to. */
export async function collectGarbage(state: State) {
  const used = new Set([...state.docs.flatMap(d => d.pages), ...state.draft?.pages ?? []].map(p => p.imageId))
  for (const key of await run<IDBValidKey[]>('images', 'readonly', s => s.getAllKeys()))
    if (!used.has(String(key))) await run('images', 'readwrite', s => s.delete(key))
}
