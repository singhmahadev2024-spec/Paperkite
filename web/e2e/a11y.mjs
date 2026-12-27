// Accessibility (axe-core) on every screen, plus a check for English left over in the Hindi interface.
// Run against `npx vite preview --port 4173`.
import { chromium } from 'playwright-core'
import { createRequire } from 'node:module'
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
const out = process.env.SHOTS ?? '/tmp'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
const found = new Map(), english = new Set(), errors = []
// product names, formats and units that stay in Latin script
const ALLOWED = /\b(Paperkite|Kit|PDFs?|ZIP|QR|UPI|ID|JPG|JPEG|PNG|A4|MB|KB|px|pt|mm|AES|Apache|https?|localhost|date|time|datetime|iso|year|month|day|weekday|n|English)\b/g
async function run(lang, theme, width) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, permissions: ['camera'] })
  const page = await context.newPage()
  page.setDefaultTimeout(40000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('dialog', d => d.accept())
  const check = async name => {
    await page.waitForTimeout(400)
    await page.addScriptTag({ path: axe })
    const violations = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations
      .map(v => ({ id: v.id, help: v.help, nodes: v.nodes.map(n => n.target.join(' ') + ' :: ' + n.html.slice(0, 90)) })))
    for (const v of violations) if (!found.has(v.id)) found.set(v.id, `${v.id} (${lang} ${theme} ${width} ${name}): ${v.help}\n    ${v.nodes.slice(0, 3).join('\n    ')}`)
    if (lang !== 'hi' || name === 'onboarding') return
    const texts = await page.evaluate(() => {
      const all = []
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('script,style,[data-user],.text,textarea') && walk.currentNode.parentElement.getClientRects().length) all.push(walk.currentNode.textContent)
      for (const e of document.querySelectorAll('[aria-label],[placeholder],[alt],[title]')) all.push(...['aria-label', 'placeholder', 'alt', 'title'].map(a => e.getAttribute(a) ?? ''))
      return all
    })
    for (const text of texts) if (/[A-Za-z]{2,}/.test(text.replace(ALLOWED, ''))) english.add(`${name}: ${text.trim()}`)
  }
  await page.goto('http://localhost:4173')
  await page.getByRole('button', { name: 'Skip' }).waitFor()
  await check('onboarding')
  await page.getByRole('button', { name: 'Skip' }).click()
  const go = async hash => { await page.evaluate(h => { location.hash = h }, hash); await page.waitForTimeout(200) }
  await go('settings')
  await page.getByLabel('Theme').selectOption(theme)
  await page.getByLabel(/App language/).selectOption(lang)
  await go('')
  await check('home-empty')
  const jpeg = await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 }), x = c.getContext('2d')
    x.fillStyle = '#333'; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#f4f1e8'; x.fillRect(80, 80, 740, 1040)
    x.fillStyle = '#111'; x.font = '56px serif'; x.fillText('giraffe notes', 130, 300)
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]
  })
  await page.locator('input[type=file]').setInputFiles([1, 2].map(i => ({ name: `p${i}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') })))
  await page.locator('.thumb, .tile').nth(1).waitFor()
  const doc = await page.evaluate(() => location.hash.slice(5))
  await check('document')
  const pageHash = async () => {
    await page.locator('.tile').first().click(); await page.locator('.stage img').waitFor()
    return page.evaluate(() => location.hash.slice(1))
  }
  const first = await pageHash(), pageId = first.split('/')[2]
  await check('page')
  for (const [name, hash] of [['text', `text/${doc}/${pageId}`], ['sign-page', `sign/${doc}/${pageId}`], ['home', ''], ['scan', 'scan'], ['tools', 'tools'],
    ...['reader', 'merge', 'split', 'compress', 'password', 'watermark', 'images', 'sign'].map(id => [`tool-${id}`, `tool/${id}`]),
    ['totext', 'totext'], ['signatures', 'signatures'], ['qr', 'qr'], ['settings', 'settings'], ['trash', 'trash'], ['help', 'help'], ['help-topic', 'help/export'],
    ['feedback', 'feedback'], ['privacy', 'legal/privacy'], ['terms', 'legal/terms'], ['licenses', 'legal/licenses']]) {
    await go(hash); await check(name)
    if (name === 'home') await page.screenshot({ path: `${out}/home-${lang}-${theme}-${width}.png` })
  }
  // dialogs, forms and states that only appear after a tap
  const open = async (hash, names, label) => {
    await go('tools'); await go(hash)
    for (const [en, hi] of names) await page.getByRole('button', { name: lang === 'hi' ? hi : en, exact: true }).first().click()
    await check(label)
    await page.screenshot({ path: `${out}/${label}-${lang}.png` })
    if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape')
  }
  await open(`doc/${doc}`, [['Export PDF', 'PDF निर्यात करें']], 'sheet-export')
  await open(`doc/${doc}`, [['Rename', 'नाम बदलें']], 'sheet-name')
  await open(`doc/${doc}`, [['Edit tags', 'टैग बदलें']], 'sheet-tags')
  await open(`doc/${doc}`, [['Split', 'बाँटें']], 'sheet-split')
  await open(first, [['Crop', 'क्रॉप']], 'crop')
  await go('tools'); await go(first); await page.locator('summary').click(); await check('adjust')
  await open(`sign/${doc}/${pageId}`, [['Add text', 'टेक्स्ट जोड़ें']], 'marks')
  await open('qr', [['Create', 'बनाएँ']], 'qr-create')
  await open('qr', [['Create', 'बनाएँ'], ['UPI', 'UPI']], 'qr-upi')
  await open('qr', [['History', 'इतिहास']], 'qr-history')
  await go(''); await page.getByRole('button', { name: lang === 'hi' ? 'नया फ़ोल्डर' : 'New folder' }).click()
  await check('sheet-folder')
  await page.getByRole('button', { name: lang === 'hi' ? 'नाम सहेजें' : 'Save name' }).click()
  await check('home-folder')
  await page.getByRole('button', { name: lang === 'hi' ? /^फ़ोल्डर .*के विकल्प$/ : /^Options for folder/ }).click()
  await check('sheet-folder-menu')
  await page.keyboard.press('Escape')
  await go('settings'); await page.getByRole('button', { name: lang === 'hi' ? 'परिचय दिखाएँ' : 'Show introduction' }).click()
  await check('introduction')
  await context.close()
}
await run('en', 'light', 390)
await run('hi', 'dark', 390)
await run('en', 'black', 1200)
await run('hi', 'light', 1200)
await browser.close()
console.log(`${found.size} kinds of accessibility violation\n${[...found.values()].join('\n')}`)
console.log(`${english.size} English strings in the Hindi interface\n${[...english].join('\n')}`)
console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors')
process.exit(found.size || errors.length ? 1 : 0)
