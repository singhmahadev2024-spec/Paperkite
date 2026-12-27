// Run against `npx vite preview --port 4173`. CAMERA is a .y4m file showing a page on a dark surface.
import { chromium } from 'playwright-core'
const out = process.env.SHOTS ?? '/tmp', exe = process.env.CHROME ?? '/usr/bin/google-chrome'
const errors = []
const open = async args => {
  const browser = await chromium.launch({ executablePath: exe, args })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
  page.setDefaultTimeout(20000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('dialog', d => d.accept())
  await page.goto('http://localhost:4173')
  await page.getByRole('button', { name: 'Skip' }).click()
  return { browser, page }
}
const { browser, page } = await open(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${process.env.CAMERA}`])
const button = name => page.getByRole('button', { name, exact: true })
const nav = name => page.locator('nav').getByRole('button', { name, exact: true })
const thumbs = () => page.locator('.strip li')
const step = async (name, fn) => { await fn(); console.log('ok', name) }
const count = async n => { await page.waitForFunction(n => document.querySelectorAll('.strip li').length === n, n); }

await step('auto capture fires once', async () => {
  await nav('Scan').click(); await page.locator('.viewfinder polygon').waitFor()
  await page.screenshot({ path: `${out}/scan-live.png` })
  await count(1); await page.waitForTimeout(3500)
  if (await thumbs().count() !== 1) throw new Error('captured the same page again')
})
await step('manual capture, retake, remove', async () => {
  await button('Capture').click(); await count(2)
  await button('Retake page 1').click(); await page.getByText('Page 1.').waitFor(); await button('Capture').click(); await page.waitForTimeout(1000); await count(2)
  await button('Remove page 2').click(); await count(1)
})
await step('unfinished scan survives a reload', async () => {
  // saving is asynchronous: reload only once the removal has reached storage
  await page.waitForFunction(() => new Promise(done => {
    const r = indexedDB.open('paperkite')
    r.onsuccess = () => { const g = r.result.transaction('state').objectStore('state').get('main'); g.onsuccess = () => { r.result.close(); done(g.result.draft?.pages.length === 1) } }
  }))
  await page.reload(); await page.locator('.strip li').waitFor(); await count(1)
  await page.getByRole('button', { name: 'Done (1 page)' }).click(); await page.getByRole('img', { name: 'Page 1' }).waitFor()
})
await step('book mode gives two pages', async () => {
  await nav('Scan').click(); await button('Auto').click(); await button('Book').click(); await page.locator('.viewfinder polygon').waitFor()
  await button('Capture').click(); await count(2); await button('Grid').click()
  await page.screenshot({ path: `${out}/scan-book.png` })
  await page.getByRole('button', { name: 'Done (2 pages)' }).click(); await page.getByRole('img', { name: 'Page 2' }).waitFor()
})
await step('ID card mode, both sides, real-size export', async () => {
  await nav('Scan').click(); await button('ID card').click(); await page.locator('.viewfinder polygon').waitFor()
  await button('Capture').click(); await count(1); await page.getByText('Back side.').waitFor()
  await button('Capture').click(); await count(2)
  if (!await button('Capture').isDisabled()) throw new Error('third side allowed')
  await page.getByRole('img', { name: 'Captured page 2' }).waitFor()
  await page.locator('.strip').scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.screenshot({ path: `${out}/scan-id.png` })
  await page.getByRole('button', { name: 'Done (2 pages)' }).click()
  await button('Export PDF').click(); await page.getByLabel('Front and back on one A4 sheet').waitFor()
  const [dl] = await Promise.all([page.waitForEvent('download'), button('Save PDF').click()])
  const { PDFDocument } = await import('@cantoo/pdf-lib'), { readFileSync } = await import('node:fs')
  const pdf = await PDFDocument.load(readFileSync(await dl.path()))
  if (pdf.getPageCount() !== 1) throw new Error('expected one sheet')
})
await browser.close()

await step('blocked camera explains itself and offers import', async () => {
  const b = await open(['--deny-permission-prompts'])
  await b.page.locator('nav').getByRole('button', { name: 'Scan' }).click()
  await b.page.getByRole('alert').waitFor()
  console.log('   message:', await b.page.getByRole('alert').innerText())
  await b.page.getByText('Import', { exact: true }).waitFor()
  await b.browser.close()
})
console.log('errors:', errors.length ? errors : 'none')
if (errors.length) process.exit(1)
