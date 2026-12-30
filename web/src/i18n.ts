import { HI } from './hi'

export type Lang = string
let lang: Lang = 'en'
export const setLang = (next: Lang) => { lang = next }
export const currentLang = () => lang

// one file per language, fetched only when chosen
const files = import.meta.glob<Record<string, string>>('./locales/*.json', { import: 'default' })
const dictionaries: Record<string, Record<string, string>> = { hi: HI }

/** Each language in its own words. Only those with a translation are offered. */
const NAMES: [string, string][] = [
  ['en', 'English'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['gu', 'ગુજરાતી'], ['kn', 'ಕನ್ನಡ'], ['ml', 'മലയാളം'], ['mr', 'मराठी'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'],
  ['de', 'Deutsch'], ['es', 'Español'], ['fr', 'Français'], ['id', 'Bahasa Indonesia'], ['it', 'Italiano'], ['nl', 'Nederlands'], ['pl', 'Polski'],
  ['pt-BR', 'Português (Brasil)'], ['tr', 'Türkçe'], ['vi', 'Tiếng Việt'], ['ru', 'Русский'], ['uk', 'Українська'], ['th', 'ไทย'], ['ja', '日本語'], ['ko', '한국어'], ['zh-CN', '简体中文'],
]
export const LANGUAGES = NAMES.filter(([code]) => code === 'en' || code === 'hi' || `./locales/${code}.json` in files)

/** Fetch a language before showing it. */
export async function loadLang(code: Lang) {
  const file = files[`./locales/${code}.json`]
  if (file && !dictionaries[code]) dictionaries[code] = await file()
}

/** The chosen language, or the closest we have to the device's. */
export function resolveLang(chosen: Lang | 'system', device: string): Lang {
  if (chosen !== 'system') return chosen
  const wanted = device.toLowerCase()
  const found = LANGUAGES.find(([c]) => c.toLowerCase() === wanted) ?? LANGUAGES.find(([c]) => c.split('-')[0] === wanted.split('-')[0])
  return found?.[0] ?? 'en'
}

/** English text is the key. {0}, {1} are filled from args, so translations may reorder them. */
export function t(key: string, ...args: unknown[]) {
  const words = dictionaries[lang]
  const text = (words && Object.hasOwn(words, key) && words[key]) || key
  return text.replace(/\{(\d)\}/g, (all, i) => Number(i) < args.length ? String(args[Number(i)] ?? '') : all)
}
