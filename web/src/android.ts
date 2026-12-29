// The Android app shows this site in a WebView and offers a message channel for what a WebView cannot do itself.
type Bridge = { postMessage: (message: string) => void; onmessage: ((event: { data: string }) => void) | null }
export type Incoming = { name: string; mime: string; bytes: Uint8Array }

const bridge = (globalThis as { PaperkiteAndroid?: Bridge }).PaperkiteAndroid
export const inAndroid = !!bridge

const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

async function send(type: 'save' | 'share', files: File[], text = '') {
  const packed = await Promise.all(files.map(async f => ({ name: f.name, mime: f.type || 'application/octet-stream', data: await base64(f) })))
  bridge!.postMessage(JSON.stringify({ type, files: packed, text }))
}

export const saveNative = (name: string, blob: Blob) => send('save', [new File([blob], name, { type: blob.type })])

let folder = ''
const folderListeners = new Set<() => void>()
/** The folder chosen for saved files; empty means the phone's usual places. */
export const saveFolder = { name: () => folder, watch: (f: () => void) => { folderListeners.add(f); return () => { folderListeners.delete(f) } } }
export const chooseSaveFolder = () => bridge?.postMessage(JSON.stringify({ type: 'chooseFolder' }))
export const clearSaveFolder = () => bridge?.postMessage(JSON.stringify({ type: 'clearFolder' }))

export type WidgetItem = { route: string; label: string }
/** Give the home screen widgets their recent documents and favourite tools. */
export const updateWidgets = (recent: WidgetItem[], tools: WidgetItem[]) => bridge?.postMessage(JSON.stringify({ type: 'widgets', recent, tools }))

/** Tell the app the page is ready, and receive files that other apps open or share with it. */
export function listen(onFiles: (files: Incoming[]) => void) {
  if (!bridge) return
  bridge.onmessage = event => {
    const message = JSON.parse(event.data) as { type: string; name: string; files: { name: string; mime: string; url: string }[] }
    if (message.type === 'folder') { folder = message.name; folderListeners.forEach(f => f()) }
    if (message.type === 'files') Promise.all(message.files.map(async f => ({ name: f.name, mime: f.mime, bytes: new Uint8Array(await (await fetch(f.url)).arrayBuffer()) }))).then(onFiles)
  }
  bridge.postMessage(JSON.stringify({ type: 'ready' }))
}

// Give the rest of the app the usual web sharing calls.
if (bridge) Object.assign(navigator, {
  canShare: () => true,
  share: ({ files = [], text = '', url = '' }: ShareData) => send('share', files, [text, url].filter(Boolean).join('\n')),
})
