import { PRIVACY, TERMS, TOPICS, type Topic } from './help'

export type HelpText = { topics: Topic[]; privacy: string[]; terms: string[] }
export type HelpFile = { groups: string[]; topics: Record<string, string[]>; privacy: string[]; terms: string[] }

const files = import.meta.glob<HelpFile>('./help-locales/*.json', { import: 'default' })
const english: HelpText = { topics: TOPICS, privacy: PRIVACY, terms: TERMS }

/** Topics keep the English ids and order; a language file lists one group name per English group. */
export function fromFile(file: HelpFile): HelpText {
  const groups = [...new Set(TOPICS.map(x => x.group))]
  return {
    topics: TOPICS.map(x => {
      const [title, ...body] = file.topics[x.id] ?? [x.title, ...x.body]
      return { id: x.id, group: file.groups[groups.indexOf(x.group)] ?? x.group, title, body }
    }),
    privacy: file.privacy, terms: file.terms,
  }
}

export async function loadHelp(lang: string): Promise<HelpText> {
  if (lang === 'hi') {
    const hi = await import('./help.hi')
    return { topics: hi.TOPICS_HI, privacy: hi.PRIVACY_HI, terms: hi.TERMS_HI }
  }
  const file = files[`./help-locales/${lang}.json`]
  return file ? fromFile(await file()) : english
}
