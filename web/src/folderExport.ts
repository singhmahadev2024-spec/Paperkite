import { zipSync } from 'fflate'
import type { Doc } from './core/library'
import { uniqueName } from './core/naming'
import { merge } from './pdftools'
import { docToSource } from './tools/shared'

export async function folderPdf(docs: Doc[]) {
  const files: Uint8Array[] = []
  for (const d of docs) files.push((await docToSource(d)).bytes)
  return merge(files)
}

/** One PDF per document. */
export async function folderZip(docs: Doc[]) {
  const files: Record<string, Uint8Array> = {}, used: string[] = []
  for (const d of docs) {
    const name = uniqueName(d.name.replace(/[\\/:*?"<>|]/g, ' '), used)
    used.push(name)
    files[`${name}.pdf`] = (await docToSource(d)).bytes
  }
  return zipSync(files, { level: 0 })
}
