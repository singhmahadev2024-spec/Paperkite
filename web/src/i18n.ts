import { HI } from './hi'

export type Lang = 'en' | 'hi'
let lang: Lang = 'en'
export const setLang = (next: Lang) => { lang = next }
export const currentLang = () => lang

/** English text is the key. {0}, {1} are filled from args, so translations may reorder them. */
export function t(key: string, ...args: unknown[]) {
  const text = (lang === 'hi' && Object.hasOwn(HI, key) && HI[key]) || key
  return text.replace(/\{(\d)\}/g, (all, i) => Number(i) < args.length ? String(args[Number(i)] ?? '') : all)
}
