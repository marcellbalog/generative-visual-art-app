// Captures a screenshot of the AI panel connected through the simple local OpenCode
// app service. Run while the studio is up (dev or `npm start`) with the OpenCode app
// running on this machine, or with LUMAFORGE_OPENCODE_SERVICE_FILE pointing at a fake
// service registration. Optional base URL argument (default http://localhost:5173).
import { chromium } from '@playwright/test'
import fs from 'node:fs'

const base = process.argv[2] ?? 'http://localhost:5173'

fs.mkdirSync('docs/screenshots', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error' && !/ReadPixels|GPU stall|GL Driver Message/i.test(m.text())) errors.push(m.text().slice(0, 300))
})
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(base, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
await page.waitForTimeout(2500)
await page.locator('[data-inspector-tab="ai"]').click()
await page.waitForFunction(() => document.querySelector('[data-testid="ai-status-title"]')?.textContent?.includes('OpenCode connected'), null, { timeout: 20000 })
await page.getByTestId('ai-connection-toggle').click()
await page.waitForTimeout(700)
await page.screenshot({ path: 'docs/screenshots/ai-opencode-app.png' })
console.log('saved docs/screenshots/ai-opencode-app.png')
if (errors.length) console.log('console errors:', errors.join('\n'))
else console.log('no console errors')
await browser.close()
