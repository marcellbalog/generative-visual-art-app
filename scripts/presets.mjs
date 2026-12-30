import { chromium } from '@playwright/test'
import fs from 'node:fs'

fs.mkdirSync('e2e-artifacts/presets', { recursive: true })
const only = process.argv.slice(2)
const ids = only.length
  ? only
  : [
      'chromaticCurrent',
      'liquidSilk',
      'nebulaBloom',
      'auroraVeil',
      'tidalInterference',
      'kaleidoBloom',
      'topographicReverie',
      'particleConstellation',
      'organicCells',
      'gargantua',
      'voltaicTempest',
      'prismCathedral',
      'hyperspace',
      'infiniteBloom',
      'fireworkFinale',
      'sunforge',
      'neonRain',
      'abyssalDrift',
      'clockworkCosmos',
      'aetherium',
      'infiniteDescent',
      'stormChaser',
      'murmuration',
      'stellarMaelstrom',
      'snowfall',
    ]
const waits = {
  particleConstellation: 6500,
  infiniteBloom: 6500,
  fireworkFinale: 5500,
  sunforge: 5500,
  neonRain: 7500,
  abyssalDrift: 5500,
  clockworkCosmos: 5500,
  aetherium: 11000,
  infiniteDescent: 5500,
  stormChaser: 5500,
  murmuration: 5500,
  stellarMaelstrom: 5500,
  snowfall: 4500,
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const logs = []
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`)
})
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.stack || e.message}`))
await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
await page.waitForTimeout(1500)

for (const id of ids) {
  try {
    const card = page.locator(`[data-preset-id="${id}"]`)
    await card.scrollIntoViewIfNeeded()
    await card.click()
    await page.waitForTimeout(waits[id] ?? 4200)
    // Collapse nothing; capture the canvas frame only.
    const frame = page.locator('[data-preview-frame]')
    await frame.screenshot({ path: `e2e-artifacts/presets/${id}.png`, timeout: 180000 })
    console.log('captured', id, await page.locator('.stage-chip-title').innerText().catch(() => ''))
  } catch (err) {
    console.log('FAILED', id, err.message)
  }
}
console.log('--- LOGS ---')
console.log(logs.slice(0, 40).join('\n'))
await browser.close()
