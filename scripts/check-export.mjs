import { chromium } from '@playwright/test'
import fs from 'node:fs'

fs.mkdirSync('e2e-artifacts', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
await page.waitForTimeout(3500)
// Pick Tidal Interference for a nice still, pause at a pleasant moment, then export 16:9 at 1×.
await page.locator('[data-preset-id="tidalInterference"]').scrollIntoViewIfNeeded()
await page.locator('[data-preset-id="tidalInterference"]').click()
await page.waitForTimeout(2500)
await page.getByTestId('play-btn').click()
await page.getByTestId('scrubber').fill('250')
await page.waitForTimeout(800)
await page.getByTestId('export-btn').click()
await page.locator('[data-export-aspect="16:9"]').click()
const dlPromise = page.waitForEvent('download', { timeout: 60000 })
await page.getByTestId('export-png-btn').click()
const dl = await dlPromise
const buf = fs.readFileSync(await dl.path())
fs.writeFileSync('e2e-artifacts/export-tidal-16x9.png', buf)
console.log('exported', dl.suggestedFilename(), buf.length, 'bytes', buf.readUInt32BE(16), 'x', buf.readUInt32BE(20))
await browser.close()
