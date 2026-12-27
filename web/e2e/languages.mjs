// Every page language: recognise a printed sample, then find it by search. Run against `npx vite preview --port 4173`.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const samples = [
  // language, font file, printed words, what to type in search
  ['Bengali', 'bengali', 'আমার ঘর', 'ghar'], ['Gujarati', 'gujarati', 'મારું ઘર', 'ghar'], ['Kannada', 'kannada', 'ನಮ್ಮ ಮನೆ', 'mane'],
  ['Malayalam', 'malayalam', 'എന്റെ വീട്', 'വീട്'], ['Marathi', 'devanagari', 'माझे घर', 'ghar'], ['Odia', 'oriya', 'ଆମ ଘର', 'ghar'],
  ['Punjabi', 'gurmukhi', 'ਮੇਰਾ ਘਰ', 'ghar'], ['Tamil', 'tamil', 'அம்மா வீடு', 'amma'], ['Telugu', 'telugu', 'మన ఇల్లు', 'mana'],
  ['Spanish', null, 'el señor García', 'garcia'], ['French', null, 'une très belle école', 'ecole'], ['German', null, 'die schöne Straße', 'schone'],
]
let failed = 0
for (const [name, font, words, query] of samples) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:4173')
  await page.getByRole('button', { name: 'Skip' }).click()
  const nav = label => page.locator('nav').getByRole('button', { name: label, exact: true })
  await nav('Settings').click()
  await page.getByRole('checkbox', { name: new RegExp(name) }).check()
  await page.getByRole('checkbox', { name: /^English/ }).uncheck()
  await nav('Home').click()
  const jpeg = await page.evaluate(async ([font, words]) => {
    if (font) { const face = new FontFace('sample', `url(ocr/${font}.ttf)`); document.fonts.add(await face.load()) }
    const c = Object.assign(document.createElement('canvas'), { width: 1200, height: 800 }), x = c.getContext('2d')
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 800); x.fillStyle = '#111'; x.font = `90px ${font ? 'sample' : 'serif'}`; x.fillText(words, 120, 380)
    return c.toDataURL('image/jpeg', 0.95).split(',')[1]
  }, [font, words])
  await page.locator('input[type=file]').setInputFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') })
  await page.getByRole('img', { name: 'Page 1' }).waitFor()
  await nav('Home').click()
  await page.getByLabel('Search names and page text').fill(query)
  const ok = await page.getByRole('button', { name: /^Preview / }).waitFor({ timeout: 60000 }).then(() => true, () => false)
  const read = await page.evaluate(() => new Promise(done => {
    const r = indexedDB.open('paperkite')
    r.onsuccess = () => { const g = r.result.transaction('state').objectStore('state').get('main'); g.onsuccess = () => done(g.result.docs[0]?.pages[0].text?.words.map(w => w.t).join(' ')) }
  }))
  console.log(ok && !errors.length ? 'ok  ' : 'FAIL', name.padEnd(10), 'printed:', words, '| read:', read, errors.join(' '))
  if (!ok || errors.length) failed++
  await context.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
