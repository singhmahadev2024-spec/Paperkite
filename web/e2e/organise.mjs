// Run against `npx vite preview --port 4173`. Uses the system Chrome.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
page.setDefaultTimeout(30000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => m.type() === 'error' && errors.push(m.text()))
page.on('dialog', d => d.accept())
await page.goto('http://localhost:4173')
await page.getByRole('button', { name: 'Skip' }).click()
const button = name => page.getByRole('button', { name, exact: true })
const nav = name => page.locator('nav').getByRole('button', { name, exact: true })
const step = async (name, fn) => { await fn(); console.log('ok', name) }
const jpeg = await page.evaluate(() => {
  const c = Object.assign(document.createElement('canvas'), { width: 600, height: 800 }), x = c.getContext('2d')
  x.fillStyle = '#333'; x.fillRect(0, 0, 600, 800); x.fillStyle = '#eee'; x.fillRect(60, 60, 480, 680)
  return c.toDataURL('image/jpeg').split(',')[1]
})
const file = n => ({ name: `p${n}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') })
const newFolder = async name => { await button('New folder').click(); await page.getByLabel('Name', { exact: true }).fill(name); await button('Save name').click() }
const scanOne = async () => {
  await page.locator('.viewfinder video').waitFor()
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth)
  const auto = button('Auto'); if (await auto.getAttribute('aria-pressed') === 'true') await auto.click()
  await button('Capture').click(); await page.locator('.strip li').first().waitFor()
}

await step('a scan started in a folder stays in it', async () => {
  await newFolder('Bills')
  await page.getByRole('button', { name: /^Bills \(/ }).click()
  await button('Scan').first().click()
  await scanOne(); await button('Done (1 page)').click()
  await page.getByLabel('Folder').locator('option:checked', { hasText: 'Bills' }).waitFor({ state: 'attached' })
})
await step('an unfinished scan is not mixed into another one', async () => {
  await nav('Scan').click(); await scanOne(); await nav('Tools').click(); await button('Scan ID card').click()
  await page.getByRole('alert').getByText('unfinished scan').waitFor()
  await button('Discard it and start a new one').click()
  await page.getByRole('button', { name: 'ID card', exact: true, pressed: true }).waitFor()
  await button('Cancel').click()
})
await step('tag filter stays visible while searching, folders are found', async () => {
  await nav('Home').click(); await page.getByLabel('Search names and page text').fill('bil')
  await page.getByLabel('Folders').getByRole('button', { name: 'Bills' }).waitFor()
  await page.getByLabel('Search names and page text').fill('')
})
await step('move to a new folder, split with numbered names', async () => {
  await page.locator('input[type=file]').setInputFiles([file(1), file(2), file(3)])
  await page.getByRole('img', { name: 'Page 3' }).waitFor()
  await button('Move to a new folder').click(); await page.getByLabel('Name', { exact: true }).fill('Trips'); await button('Save name').click()
  await page.getByLabel('Folder').locator('option:checked', { hasText: 'Trips' }).waitFor({ state: 'attached' })
  const name = await page.locator('h1').innerText()
  await button('Split').click(); await button('Every page').click(); await page.getByText('You will get: 1, 2, 3').waitFor()
  await button('Split into 3 documents').click()
  await page.getByText(`${name} (3)`).first().waitFor()
})
await step('password must be typed twice', async () => {
  await page.locator('button.open').first().click(); await button('Export PDF').click()
  await page.getByLabel('Open password (optional)').fill('secret1')
  if (!await button('Save PDF').isDisabled()) throw new Error('saved without confirmation')
  await page.getByLabel('Type the password again').fill('secret1')
  await page.getByLabel('Page size').selectOption('a3'); await page.getByLabel('Page numbers').check()
  await page.getByLabel('Number position').selectOption('right')
  await Promise.all([page.waitForEvent('download'), button('Save PDF').click()])
})
await step('delete a folder with its documents, then restore all', async () => {
  await nav('Home').click(); await button('Options for folder Trips').click(); await button('Delete folder and documents').click()
  await nav('Settings').click(); await button('Recently deleted').click()
  await page.getByText('Days left: 30').first().waitFor()
  await button('Restore all').click(); await page.getByText('Nothing here.').waitFor()
})
console.log('errors:', errors.length ? errors : 'none')
await browser.close()
if (errors.length) process.exit(1)
