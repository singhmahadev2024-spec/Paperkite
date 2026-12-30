// Run against `npx vite preview --port 4173`. Needs Chrome and pdftotext.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
const out = process.env.SHOTS ?? '/tmp'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
page.setDefaultTimeout(60000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => m.type() === 'error' && !m.text().startsWith('Warning: Parameter not found') && errors.push(m.text()))
await page.goto('http://localhost:4173')
const button = name => page.getByRole('button', { name, exact: true })
const nav = name => page.locator('nav').getByRole('button', { name, exact: true })
const step = async (name, fn) => { await fn(); console.log('ok', name) }

await step('onboarding shows once', async () => {
  await page.getByRole('heading', { name: 'Meet Kit' }).waitFor(); await page.screenshot({ path: `${out}/onboarding.png` })
  for (let i = 0; i < 5; i++) await button('Next').click()
  await button('Get started').click(); await page.reload(); await page.getByRole('heading', { name: 'Your desk' }).waitFor()
})
await step('favourite tools follow use', async () => {
  await nav('Tools').click(); await button('Split').click(); await nav('Home').click()
  const first = await page.getByLabel('Favourite tools').getByRole('button').first().innerText()
  if (first !== 'Split') throw new Error(`expected Split first, got ${first}`)
})
await step('searchable PDF from a scanned page, English and Hindi', async () => {
  await nav('Settings').click(); await page.getByRole('checkbox', { name: /Hindi/ }).check(); await nav('Home').click()
  const jpg = await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 1000, height: 1300 }), x = c.getContext('2d')
    x.fillStyle = '#333'; x.fillRect(0, 0, 1000, 1300); x.fillStyle = '#f4f1e8'; x.fillRect(80, 80, 840, 1140)
    x.fillStyle = '#111'; x.font = '52px serif'; ['Quarterly electricity statement', 'मासिक किराया रसीद'].forEach((l, i) => x.fillText(l, 140, 260 + i * 110))
    return c.toDataURL('image/jpeg', 0.95).split(',')[1]
  })
  await page.locator('input[type=file]').setInputFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') })
  await page.getByRole('img', { name: 'Page 1' }).waitFor()
  await button('Export PDF').click()
  const [dl] = await Promise.all([page.waitForEvent('download'), button('Save PDF').click()])
  const text = execFileSync('pdftotext', [await dl.path(), '-']).toString()
  console.log('   extracted:', text.replace(/\s+/g, ' ').trim())
  if (!text.includes('electricity') || !text.includes('किराया')) throw new Error('text layer missing')
})
await step('help, legal, feedback', async () => {
  await nav('Settings').click(); await button('Help').click()
  await page.getByLabel('Search help').fill('password'); await button('Password protection').click(); await page.getByText('AES-256', { exact: false }).waitFor()
  await nav('Settings').click(); await button('Licenses').click(); await page.getByText('Noto Sans fonts for nine Indian scripts', { exact: false }).waitFor()
  await nav('Settings').click(); await button('Send feedback').click(); await page.getByLabel('Message').fill('Nice'); await button('Share message').waitFor()
})
await step('wide screen uses a sidebar', async () => {
  await page.setViewportSize({ width: 1280, height: 800 }); await nav('Home').click()
  const side = await page.locator('nav').boundingBox(), main = await page.locator('main').boundingBox()
  if (side.height < 700 || main.x < side.width) throw new Error('layout overlaps')
  await page.screenshot({ path: `${out}/wide.png` })
  await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: `${out}/home2.png` })
})
console.log('errors:', errors.length ? errors : 'none')
await browser.close()
if (errors.length) process.exit(1)
