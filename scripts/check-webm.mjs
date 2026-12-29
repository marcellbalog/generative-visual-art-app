import { chromium } from '@playwright/test'
import fs from 'node:fs'

fs.mkdirSync('e2e-artifacts/tour', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const logs = []
page.on('console', (m) => {
  if (m.type() === 'error') logs.push(`[error] ${m.text().slice(0, 300)}`)
})
await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
await page.waitForTimeout(2500)
// Use the shortest loop (6s) so the real-time recording check is quick.
await page.getByTestId('duration-select').selectOption('6')
await page.getByTestId('export-btn').click()
await page.getByTestId('export-modal').waitFor()
const supported = (await page.locator('[data-testid="webm-unsupported"]').count()) === 0
console.log('webm supported in browser:', supported)
if (supported) {
  const dlPromise = page.waitForEvent('download', { timeout: 150000 })
  await page.getByTestId('export-webm-btn').click()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'e2e-artifacts/tour/export-recording.png' })
  try {
    const dl = await dlPromise
    const p = await dl.path()
    const buf = fs.readFileSync(p)
    fs.writeFileSync('e2e-artifacts/tour/loop-sample.webm', buf)
    console.log('downloaded:', dl.suggestedFilename(), 'bytes:', buf.length, 'magic:', buf.subarray(0, 4).toString('hex'))
  } catch (e) {
    console.log('download failed:', e.message.split('\n')[0])
    const err = await page.locator('[data-testid="export-error"], .export-loop .inline-alert').allInnerTexts()
    console.log('errors in modal:', err)
  }
}
console.log(logs.join('\n') || 'no console errors')
await browser.close()
