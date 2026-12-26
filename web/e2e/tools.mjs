// Run against `npx vite preview --port 4173`. Uses the system Chrome.
import { chromium } from 'playwright-core'
import { PDFDocument, StandardFonts, degrees } from '@cantoo/pdf-lib'
const out = process.env.SHOTS ?? '/tmp'
const make = async pages => {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica)
  for (let i = 1; i <= pages; i++) { const p = pdf.addPage([420, 595]); p.drawText(`Sample page ${i}`, { x: 60, y: 500, size: 30, font }); if (i === 2) p.setRotation(degrees(90)) }
  return Buffer.from(await pdf.save())
}
const two = { name: 'two.pdf', mimeType: 'application/pdf', buffer: await make(2) }
const three = { name: 'three.pdf', mimeType: 'application/pdf', buffer: await make(3) }
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => m.type() === 'error' && errors.push(m.text()))
page.on('dialog', d => d.accept())
await page.goto('http://localhost:4173')
await page.getByRole('button', { name: 'Skip' }).click()
const button = name => page.getByRole('button', { name, exact: true })
const tool = async (name, files) => { await button('Tools').click(); await button(name).click(); await page.locator('label', { hasText: 'Choose from this device' }).locator('input').setInputFiles(files) }
const done = () => page.getByRole('heading', { name: 'Done' }).waitFor()
const step = async (name, fn) => { await fn(); console.log('ok', name) }

await step('reader', async () => {
  await tool('Read PDF', two); await page.getByText('Page 1 of 2').waitFor(); await page.getByRole('img', { name: 'Page 1' }).waitFor()
  await button('Next page').click(); await page.getByRole('img', { name: 'Page 2' }).waitFor()
  await button('Continuous').click(); await button('Pages').click(); await button('Zoom in').click()
})
await step('merge', async () => {
  await tool('Merge', [two, three]); await button('Continue with 2').click(); await button('Merge PDFs').click(); await done()
  await page.getByText('5 pages').waitFor()
})
await step('split', async () => {
  await tool('Split', three); await page.getByLabel('Pages, for example').fill('1-2, 3'); await button('Split PDF').click(); await done()
  const [dl] = await Promise.all([page.waitForEvent('download'), button('Save all as ZIP').click()]); if (!dl.suggestedFilename().endsWith('.zip')) throw new Error('no zip')
})
await step('compress', async () => { await tool('Compress', two); await button('Compress PDF').click(); await done() })
await step('password add, wrong then right removal', async () => {
  await tool('Password', two)
  await page.getByLabel('New password').fill('Kite-2026'); await page.getByLabel('Type it again').fill('Kite-2026')
  await button('Add password').click(); await done()
  const [dl] = await Promise.all([page.waitForEvent('download'), button('Save').click()])
  const locked = await dl.path()
  await tool('Password', locked)
  await page.getByLabel('Current password').fill('nope'); await button('Remove password').click(); await page.getByRole('alert').waitFor()
  await page.getByLabel('Current password').fill('Kite-2026'); await button('Remove password').click(); await done()
  await tool('Read PDF', locked); await page.getByLabel('Password').fill('Kite-2026'); await button('Unlock').click(); await page.getByText('Page 1 of 2').waitFor()
})
await step('watermark', async () => {
  await tool('Watermark', two); await page.getByRole('img', { name: 'Preview of page 1' }).waitFor()
  await page.screenshot({ path: `${out}/watermark.png` })
  await button('Add watermark').click(); await done()
})
await step('pdf to images', async () => { await tool('PDF to images', two); await button('Make images').click(); await done(); if (await page.getByRole('textbox').count() !== 2) throw new Error('expected 2 images') })
await step('draw signature and sign', async () => {
  await button('Tools').click(); await button('My signatures').click()
  const box = await page.getByLabel('Signature pad').boundingBox()
  await page.mouse.move(box.x + 30, box.y + 80); await page.mouse.down()
  for (let i = 1; i < 20; i++) await page.mouse.move(box.x + 30 + i * 14, box.y + 80 + Math.sin(i) * 30)
  await page.mouse.up(); await button('Save drawing').click(); await page.getByText('Saved.').waitFor()
  await tool('Sign', two); await page.getByRole('img', { name: 'Page 1' }).waitFor()
  await button('Add signature').click(); await button('Add date').click(); await button('Add checkbox').click()
  const mark = await page.getByRole('button', { name: 'signature mark' }).boundingBox()
  await page.mouse.move(mark.x + mark.width / 2, mark.y + mark.height / 2); await page.mouse.down(); await page.mouse.move(mark.x + mark.width / 2, mark.y + 130, { steps: 5 }); await page.mouse.up()
  await page.screenshot({ path: `${out}/sign.png` })
  await button('Save signed PDF').click(); await done()
  await page.screenshot({ path: `${out}/done.png` })
})
await page.screenshot({ path: `${out}/done.png` })
await button('Tools').click(); await button('My signatures').waitFor(); await page.screenshot({ path: `${out}/tools.png` })
console.log('errors:', errors.length ? errors : 'none')
await browser.close()
