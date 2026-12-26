// Run against `npx vite preview --port 4173`.
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { PDFDocument } from '@cantoo/pdf-lib'
import { unzipSync } from 'fflate'
const out = process.env.SHOTS ?? '/tmp'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, acceptDownloads: true })
const page = await context.newPage(), cdp = await context.newCDPSession(page)
page.setDefaultTimeout(40000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => m.type() === 'error' && !m.text().startsWith('Warning: Parameter not found') && errors.push(m.text()))
page.on('dialog', d => d.accept())
await page.goto('http://localhost:4173')
await page.getByRole('button', { name: 'Skip' }).click()
const button = name => page.getByRole('button', { name, exact: true })
const nav = name => page.locator('nav').getByRole('button', { name, exact: true })
const step = async (name, fn) => { await fn(); console.log('ok', name) }
const download = async click => { const [dl] = await Promise.all([page.waitForEvent('download'), click()]); return readFileSync(await dl.path()) }
const image = text => page.evaluate(text => {
  const c = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 }), x = c.getContext('2d')
  x.fillStyle = '#333'; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#f4f1e8'; x.fillRect(80, 80, 740, 1040)
  x.fillStyle = '#111'; x.font = '56px serif'; x.fillText(text, 130, 300)
  return c.toDataURL('image/jpeg', 0.9).split(',')[1]
}, text).then(b => ({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b, 'base64') }))
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })

await step('two documents and a folder', async () => {
  for (const names of [['giraffe notes', 'second page'], ['walrus report']]) {
    const files = []; for (const n of names) files.push(await image(n))
    await page.locator('input[type=file]').setInputFiles(files)
    await page.getByRole('img', { name: `Page ${names.length}` }).waitFor()
    await nav('Home').click()
  }
  await button('New folder').click(); await button('Save name').click()
})
await step('folder menu: add documents, export as PDF and ZIP', async () => {
  await button('Options for folder New folder').click(); await button('Add documents').click()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await button('Add 2 to folder').click()
  await button('Options for folder New folder').click()
  const pdf = await PDFDocument.load(await download(() => button('Export as one PDF').click()))
  if (pdf.getPageCount() !== 3) throw new Error(`expected 3 pages, got ${pdf.getPageCount()}`)
  await button('Options for folder New folder').click()
  const zip = unzipSync(await download(() => button('Export as ZIP').click()))
  if (Object.keys(zip).length !== 2) throw new Error('expected 2 files in the ZIP')
})
await step('recent rows, grid view, document menu', async () => {
  await page.getByLabel('Recent', { exact: true }).waitFor()
  await button('Grid view').click()
  await page.locator('.grid.docs .more').first().click(); await button('Rename').click()
  await page.getByLabel('Name', { exact: true }).fill('Renamed here'); await button('Save name').click()
  await page.locator('.grid.docs').getByText('Renamed here').waitFor()
  await page.screenshot({ path: `${out}/grid.png` })
  await button('Grid view').click()
})
await step('search preview highlights the word', async () => {
  await page.getByLabel('Search names and page text').fill('giraffe')
  await page.getByRole('button', { name: /^Preview / }).click()
  await page.locator('.found').first().waitFor()
  await page.getByRole('img', { name: 'Matching page' }).waitFor()
  await page.screenshot({ path: `${out}/peek.png` })
  await button('Open page').click(); await page.getByRole('heading', { name: 'Page 1 of 2' }).waitFor()
})
await step('swipe turns the page, pinch zooms', async () => {
  await page.locator('.stage img').waitFor()
  const box = await page.locator('.stage').boundingBox(), y = box.y + box.height / 2, mid = box.x + box.width / 2
  await touch('touchStart', [[mid + 100, y]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[mid + 100 - i * 25, y]]); await touch('touchEnd', [])
  await page.getByRole('heading', { name: 'Page 2 of 2' }).waitFor()
  await page.locator('.stage img').waitFor()
  await touch('touchStart', [[mid - 30, y], [mid + 30, y]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[mid - 30 - i * 10, y], [mid + 30 + i * 10, y]]); await touch('touchEnd', [])
  await page.locator('.stage[data-zoomed]').waitFor()
  await page.getByRole('heading', { name: 'Page 2 of 2' }).waitFor()
})
await step('book layout export', async () => {
  await button('Done').click(); await button('Export PDF').click()
  await page.getByLabel('Book layout').check()
  const pdf = await PDFDocument.load(await download(() => button('Save PDF').click()))
  if (pdf.getPageCount() !== 1 || pdf.getPage(0).getWidth() < pdf.getPage(0).getHeight()) throw new Error('not a single landscape spread')
})
console.log('errors:', errors.length ? errors : 'none')
await browser.close()
if (errors.length) process.exit(1)
