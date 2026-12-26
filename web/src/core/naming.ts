const pad = (n: number) => String(n).padStart(2, '0')

export function uniqueName(name: string, existing: string[]) {
  const taken = new Set(existing.map(n => n.toLowerCase()))
  let out = name
  for (let n = 2; taken.has(out.toLowerCase()); n++) out = `${name} (${n})`
  return out
}

export function fillTemplate(template: string, at: Date, existing: string[]) {
  const date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
  const time = `${pad(at.getHours())}.${pad(at.getMinutes())}`
  const values: Record<string, string> = {
    date, time, datetime: `${date} ${time}`, iso: `${date}T${time}`,
    year: String(at.getFullYear()), month: pad(at.getMonth() + 1), day: pad(at.getDate()),
    weekday: at.toLocaleDateString(undefined, { weekday: 'long' }),
  }
  const filled = template.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all).trim()
  if (!filled.includes('{n}')) return uniqueName(filled || `Scan ${date} ${time}`, existing)
  const taken = new Set(existing.map(n => n.toLowerCase()))
  let n = 1
  while (taken.has(filled.replaceAll('{n}', String(n)).toLowerCase())) n++
  return filled.replaceAll('{n}', String(n))
}

export const BUILT_IN_TEMPLATES = ['Scan {datetime}', 'Document {date}', '{weekday} {date}', 'Scan {n}']
