export type Ink = 'navy' | 'black' | 'blue' | 'red'
export const INKS: Record<Ink, string> = { navy: '#14225c', black: '#111111', blue: '#1550d8', red: '#c3202c' }
export type MarkKind = 'signature' | 'initials' | 'text' | 'date' | 'checkbox'
/** Position and size are fractions of the page, origin top-left. value: PNG data URL, text, or "on"/"off". */
export type Mark = { id: string; page: number; kind: MarkKind; x: number; y: number; w: number; h: number; value: string; ink: Ink }
export type Signature = { id: string; png: string; initials: boolean; first: boolean }

const make = (w: number, h: number) => {
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const
}
export const bitmap = async (url: string) => createImageBitmap(await (await fetch(url)).blob())

/** Draw text as an image so every script the device can show also reaches the PDF. */
export function textImage(text: string, color: string) {
  const size = 96, font = `600 ${size}px system-ui, sans-serif`
  const [, probe] = make(1, 1)
  probe.font = font
  const [c, x] = make(probe.measureText(text).width + size * 0.2, size * 1.3)
  x.font = font; x.fillStyle = color; x.textBaseline = 'middle'
  x.fillText(text, size * 0.1, c.height / 2)
  return c
}

export async function markImage(mark: Mark): Promise<HTMLCanvasElement> {
  const color = INKS[mark.ink]
  if (mark.kind === 'text' || mark.kind === 'date') return textImage(mark.value || ' ', color)
  if (mark.kind === 'checkbox') {
    const [c, x] = make(100, 100)
    x.strokeStyle = color; x.lineWidth = 8; x.strokeRect(6, 6, 88, 88)
    if (mark.value === 'on') { x.lineWidth = 12; x.beginPath(); x.moveTo(22, 52); x.lineTo(43, 73); x.lineTo(80, 28); x.stroke() }
    return c
  }
  const image = await bitmap(mark.value), [c, x] = make(image.width, image.height)
  x.drawImage(image, 0, 0)
  x.globalCompositeOperation = 'source-in'
  x.fillStyle = color; x.fillRect(0, 0, c.width, c.height)
  return c
}

export const pngBytes = async (c: HTMLCanvasElement) => new Uint8Array(await (await fetch(c.toDataURL('image/png'))).arrayBuffer())

/** Width and height (as page fractions) that keep the mark's own shape. */
export async function markSize(mark: Mark, pageW: number, pageH: number) {
  const image = await markImage(mark)
  const scale = mark.kind === 'text' || mark.kind === 'date' ? 0.035 * pageH / image.height : mark.kind === 'checkbox' ? 0.04 * pageW / image.width : 0.3 * pageW / image.width
  const k = Math.min(1, 0.9 * pageW / (image.width * scale))
  return { w: image.width * scale * k / pageW, h: image.height * scale * k / pageH }
}

/** Keep only the dark strokes of a photo of a signature, cropped to the ink. */
export function extractInk(source: HTMLCanvasElement): string | null {
  const x = source.getContext('2d')!
  // a transparent drawing pad counts as white paper
  x.globalCompositeOperation = 'destination-over'
  x.fillStyle = '#fff'; x.fillRect(0, 0, source.width, source.height)
  x.globalCompositeOperation = 'source-over'
  const data = x.getImageData(0, 0, source.width, source.height), px = data.data
  let total = 0
  for (let i = 0; i < px.length; i += 4) total += (px[i] + px[i + 1] + px[i + 2]) / 3
  const paper = total / (px.length / 4)
  let left = source.width, top = source.height, right = -1, bottom = -1
  for (let i = 0; i < px.length; i += 4) {
    const light = (px[i] + px[i + 1] + px[i + 2]) / 3
    const alpha = Math.max(0, Math.min(255, (paper * 0.8 - light) * 6))
    px[i] = px[i + 1] = px[i + 2] = 0; px[i + 3] = alpha
    if (alpha > 40) {
      const at = i / 4, cx = at % source.width, cy = (at / source.width) | 0
      left = Math.min(left, cx); right = Math.max(right, cx); top = Math.min(top, cy); bottom = Math.max(bottom, cy)
    }
  }
  if (right < 0) return null
  x.putImageData(data, 0, 0)
  const [out, o] = make(right - left + 1, bottom - top + 1)
  o.drawImage(source, left, top, out.width, out.height, 0, 0, out.width, out.height)
  return out.toDataURL('image/png')
}
