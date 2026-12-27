/** Languages that pages can be read in. ids are Tesseract's; script picks the font for searchable PDFs. */
export const OCR_LANGUAGES = [
  { id: 'eng', code: 'en', name: 'English', native: 'English' },
  { id: 'hin', code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { id: 'ben', code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { id: 'guj', code: 'gu', name: 'Gujarati', native: 'ગુજરાતી' },
  { id: 'kan', code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ' },
  { id: 'mal', code: 'ml', name: 'Malayalam', native: 'മലയാളം' },
  { id: 'mar', code: 'mr', name: 'Marathi', native: 'मराठी' },
  { id: 'ori', code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ' },
  { id: 'pan', code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { id: 'tam', code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { id: 'tel', code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { id: 'spa', code: 'es', name: 'Spanish', native: 'Español' },
  { id: 'fra', code: 'fr', name: 'French', native: 'Français' },
  { id: 'deu', code: 'de', name: 'German', native: 'Deutsch' },
] as const

/** Indic scripts, each a 128-character Unicode block. */
export const SCRIPTS = [
  ['devanagari', 0x900], ['bengali', 0x980], ['gurmukhi', 0xa00], ['gujarati', 0xa80],
  ['oriya', 0xb00], ['tamil', 0xb80], ['telugu', 0xc00], ['kannada', 0xc80], ['malayalam', 0xd00],
] as const
export type Script = (typeof SCRIPTS)[number][0]

export function scriptOf(text: string): Script | undefined {
  for (const c of text) {
    const n = c.codePointAt(0)!
    // the danda punctuation marks are shared by several scripts
    if (n === 0x964 || n === 0x965) continue
    const found = SCRIPTS.find(([, base]) => n >= base && n < base + 128)
    if (found) return found[0]
  }
}

/** Turn a language on or off in a "eng+hin" setting; at least one stays on. */
export function toggleLanguage(setting: string, id: string) {
  const on = setting.split('+')
  const next = on.includes(id) ? on.filter(x => x !== id) : [...on, id]
  return next.length ? OCR_LANGUAGES.map(l => l.id).filter(x => next.includes(x)).join('+') : setting
}
