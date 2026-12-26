export const clampZoom = (z: number) => Math.min(4, Math.max(1, z))
/** A quick, mostly horizontal drag turns the page. Returns -1 previous, 1 next, 0 nothing. */
export const swipe = (dx: number, dy: number) => Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 ? 0 : dx < 0 ? 1 : -1
export const remember = (list: string[], id: string, count = 6) => [id, ...list.filter(x => x !== id)].slice(0, count)
