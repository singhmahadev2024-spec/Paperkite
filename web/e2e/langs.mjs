// Run against `npx vite preview --port 4173`. Picks every language in turn and looks for breakage.
import { chromium } from 'playwright-core'
const out = process.env.SHOTS ?? '/tmp'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' })
const page = await browser.newPage({ viewport: { width: 360, height: 780 } })
const errors = []
page.on('pageerror', e => errors.push(e.message))
await page.goto('http://localhost:4173')
const next = () => page.locator('.onboarding button.primary').click()
for (let i = 0; i < 3; i++) await next()
const codes = await page.locator('select option').evaluateAll(all => all.map(o => o.value).filter(v => v !== 'system'))
for (let i = 0; i < 3; i++) await next()
await page.locator('nav').waitFor()
for (const code of codes) {
  await page.goto('http://localhost:4173/#settings')
  const select = page.locator('select').filter({ has: page.locator('option[value="hi"]') })
  await select.selectOption(code)
  await page.waitForFunction(c => document.documentElement.lang === c, code)
  for (const where of ['settings', '', 'tools']) {
    await page.goto(`http://localhost:4173/#${where}`)
    await page.waitForTimeout(250)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    const clipped = await page.locator('nav button').evaluateAll(all => all.filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || b.scrollWidth > b.clientWidth + 1 }).map(b => b.textContent))
    if (clipped.length) errors.push(`${code} /${where}: menu labels cut off: ${clipped}`)
    if (wide > 1) errors.push(`${code} /${where}: ${wide}px sideways scroll`)
    await page.screenshot({ path: `${out}/lang-${code}-${where || 'home'}.png` })
  }
  console.log('ok', code)
}
console.log(errors.length ? errors : 'errors: none')
await browser.close()
process.exit(errors.length ? 1 : 0)
