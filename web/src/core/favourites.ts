export const FAVOURITE_CHOICES = [
  ['tool/sign', 'Sign'], ['tool/merge', 'Merge'], ['qr', 'QR & barcode'], ['totext', 'Image to text'], ['tool/reader', 'Read PDF'],
  ['tool/compress', 'Compress'], ['tool/split', 'Split'], ['tool/password', 'Password'], ['tool/watermark', 'Watermark'], ['tool/images', 'PDF to images'],
] as const

/** Most used first; unused tools keep the default order. */
export const favourites = (uses: Record<string, number>, count = 4) =>
  [...FAVOURITE_CHOICES].sort((a, b) => (uses[b[0]] ?? 0) - (uses[a[0]] ?? 0)).slice(0, count)

export const TIPS = [
  'Put the page on a darker surface for cleaner edges.', 'Use -word in search to leave results out.', 'ID cards can export at real size on one sheet.',
  'Rename can use the heading found on the page.', 'Hold to compare shows a page before adjustments.', 'Export the documents you cannot afford to lose.',
]
export const dailyTip = (now: number) => TIPS[Math.floor(now / 864e5) % TIPS.length]
