import { chromium } from '@playwright/test'

const base = process.argv[2] || 'http://127.0.0.1:8787'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const logs = []
page.on('console', (m) => {
  if (m.type() === 'error') logs.push(`[error] ${m.text().slice(0, 400)}`)
})
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
const res = await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 })
await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
await page.waitForTimeout(3000)
const info = await page.evaluate(async () => {
  const c = document.querySelector('[data-testid="stage-canvas"]')
  const health = await (await fetch('/api/health')).json()
  const status = await (await fetch('/api/ai/status')).json()
  return {
    canvas: { w: c.width, h: c.height },
    title: document.querySelector('.stage-chip-title')?.textContent,
    health,
    aiState: status.state,
    aiMessage: String(status.message).slice(0, 120),
  }
})
console.log('http status', res.status())
console.log(JSON.stringify(info, null, 1))
console.log(logs.join('\n') || 'no console errors')
await page.screenshot({ path: 'e2e-artifacts/prod-home.png' })
await browser.close()
