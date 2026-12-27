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

/** Tell the app the page is ready, and receive files that other apps open or share with it. */
export function listen(onFiles: (files: Incoming[]) => void) {
  if (!bridge) return
  bridge.onmessage = event => {
    const message = JSON.parse(event.data) as { type: string; files: { name: string; mime: string; data: string }[] }
    if (message.type === 'files') onFiles(message.files.map(f => ({ name: f.name, mime: f.mime, bytes: Uint8Array.from(atob(f.data), c => c.charCodeAt(0)) })))
  }
  bridge.postMessage(JSON.stringify({ type: 'ready' }))
}

// Give the rest of the app the usual web sharing calls.
if (bridge) Object.assign(navigator, {
  canShare: () => true,
  share: ({ files = [], text = '', url = '' }: ShareData) => send('share', files, [text, url].filter(Boolean).join('\n')),
})
