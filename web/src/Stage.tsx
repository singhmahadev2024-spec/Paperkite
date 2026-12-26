import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { clampZoom, swipe } from './core/gesture'

/** Page view with pinch zoom, double tap zoom and swipe between pages. */
export function Stage({ page, zoom, onZoom, onSwipe, children }: { page: string; zoom: number; onZoom: (z: number) => void; onSwipe: (step: number) => void; children: ReactNode }) {
  const points = useRef(new Map<number, { x: number; y: number }>())
  const start = useRef<{ x: number; y: number; gap: number; zoom: number } | null>(null)
  const [pinched, setPinched] = useState(false)
  useEffect(() => { points.current.clear(); start.current = null }, [page])
  const gap = () => { const [a, b] = [...points.current.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
  const down = (e: PointerEvent) => {
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (points.current.size === 1) { start.current = { x: e.clientX, y: e.clientY, gap: 0, zoom }; setPinched(false) }
    else if (start.current) { start.current = { ...start.current, gap: gap(), zoom }; setPinched(true) }
  }
  const move = (e: PointerEvent) => {
    if (!points.current.has(e.pointerId)) return
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const s = start.current
    if (s?.gap && points.current.size === 2) onZoom(clampZoom(s.zoom * gap() / s.gap))
  }
  const up = (e: PointerEvent) => {
    const s = start.current
    if (points.current.delete(e.pointerId) && !points.current.size && s) {
      if (!pinched && zoom === 1) { const step = swipe(e.clientX - s.x, e.clientY - s.y); if (step) onSwipe(step) }
      start.current = null
    }
  }
  return <div className="stage" style={{ touchAction: zoom > 1 ? 'pan-x pan-y' : 'pan-y', ['--zoom' as string]: zoom }} data-zoomed={zoom > 1 || undefined}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={e => points.current.delete(e.pointerId)} onDragStart={e => e.preventDefault()} onDoubleClick={() => onZoom(zoom > 1 ? 1 : 2)}>{children}</div>
}
