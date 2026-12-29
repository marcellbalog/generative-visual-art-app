import { chromium } from '@playwright/test'
import fs from 'node:fs'

fs.mkdirSync('e2e-artifacts', { recursive: true })
const outName = process.argv[2] || 'home'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const logs = []
page.on('console', (m) => {
  logs.push(`[${m.type()}] ${m.text()}`)
})
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.stack || e.message}`))
await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 60000 })
try {
  await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
  await page.waitForTimeout(5000)
  const info = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="stage-canvas"]')
    const gl = c ? c.getContext('webgl2') || c.getContext('webgl') : null
    const dbg = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null
    return {
      canvas: c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null,
      renderer: gl && dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
      split: document.querySelector('.app')?.getAttribute('data-left-collapsed'),
      bodyText: document.body.innerText.slice(0, 400),
    }
  })
  console.log(JSON.stringify(info, null, 2))
  await page.screenshot({ path: `e2e-artifacts/${outName}.png` })
} catch (err) {
  console.log('ERROR:', err.message)
  await page.screenshot({ path: `e2e-artifacts/${outName}-error.png` })
}
console.log('--- LOGS ---')
console.log(logs.join('\n'))
await browser.close()
