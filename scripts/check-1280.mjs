import { chromium } from '@playwright/test'
import fs from 'node:fs'

fs.mkdirSync('e2e-artifacts/tour', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
const logs = []
page.on('console', (m) => {
  if (m.type() === 'error') logs.push(`[error] ${m.text().slice(0, 300)}`)
})
await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
await page.waitForTimeout(3500)
await page.screenshot({ path: 'e2e-artifacts/tour/home-1280.png' })
const metrics = await page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  return {
    body: [document.body.scrollWidth, document.body.clientWidth, document.body.scrollHeight, document.body.clientHeight],
    transport: [q('.transport').scrollWidth, q('.transport').clientWidth],
    topbar: [q('.topbar').scrollWidth, q('.topbar').clientWidth],
    inspectorBody: [q('.inspector-body').scrollWidth, q('.inspector-body').clientWidth],
    leftBody: [q('.left-body').scrollWidth, q('.left-body').clientWidth],
    frame: q('[data-preview-frame]').getBoundingClientRect().toJSON(),
  }
})
console.log(JSON.stringify(metrics, null, 1))
console.log(logs.join('\n') || 'no console errors')
await browser.close()
