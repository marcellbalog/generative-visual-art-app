import { chromium } from '@playwright/test'
import fs from 'node:fs'

const PRESETS = [
  ['chromaticCurrent', 'Chromatic Current'],
  ['liquidSilk', 'Liquid Silk'],
  ['nebulaBloom', 'Nebula Bloom'],
  ['auroraVeil', 'Aurora Veil'],
  ['tidalInterference', 'Tidal Interference'],
  ['kaleidoBloom', 'Kaleido Bloom'],
  ['topographicReverie', 'Topographic Reverie'],
  ['particleConstellation', 'Particle Constellation'],
  ['organicCells', 'Organic Cells'],
  ['gargantua', 'Gargantua'],
  ['voltaicTempest', 'Voltaic Tempest'],
  ['prismCathedral', 'Prism Cathedral'],
  ['hyperspace', 'Hyperspace'],
  ['infiniteBloom', 'Infinite Bloom'],
  ['fireworkFinale', 'Firework Finale'],
  ['sunforge', 'Sunforge'],
  ['neonRain', 'Neon Rain'],
  ['abyssalDrift', 'Abyssal Drift'],
  ['clockworkCosmos', 'Clockwork Cosmos'],
  ['aetherium', 'Aetherium'],
  ['infiniteDescent', 'Infinite Descent'],
  ['stormChaser', 'Storm Chaser'],
  ['murmuration', 'Murmuration'],
  ['stellarMaelstrom', 'Stellar Maelstrom'],
  ['snowfall', 'Snowfall'],
]
const PRESET_WAITS = {
  particleConstellation: 3600,
  infiniteBloom: 3600,
  gargantua: 3600,
  fireworkFinale: 3000,
  sunforge: 3000,
  neonRain: 6200,
  abyssalDrift: 3000,
  clockworkCosmos: 2800,
  aetherium: 6200,
  infiniteDescent: 3000,
  stormChaser: 5000,
  murmuration: 3000,
  stellarMaelstrom: 3600,
  snowfall: 3200,
}

fs.mkdirSync('docs/screenshots/presets', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error' && !/ReadPixels|GPU stall|GL Driver Message/i.test(m.text())) errors.push(m.text().slice(0, 300))
})
page.on('pageerror', (e) => errors.push(e.message))
await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
await page.waitForTimeout(3500)
// Wait for all preset thumbnails so the library looks complete in screenshots.
for (let i = 0; i < 200; i++) {
  if ((await page.locator('.preset-thumb img').count()) >= 25) break
  await page.waitForTimeout(500)
}
await page.waitForTimeout(1500)
await page.screenshot({ path: 'docs/screenshots/studio-home.png' })
console.log('saved studio-home.png')

for (const [id, name] of PRESETS) {
  const card = page.locator(`[data-preset-id="${id}"]`)
  await card.scrollIntoViewIfNeeded()
  await card.click()
  await page.waitForTimeout(300)
  if ((await page.locator('.stage-chip-title').innerText().catch(() => '')) !== name) {
    console.log('title mismatch', id, await page.locator('.stage-chip-title').innerText().catch(() => ''))
  }
  await page.waitForTimeout(PRESET_WAITS[id] ?? 2200)
  await page.locator('[data-preview-frame]').screenshot({ path: `docs/screenshots/presets/${id}.png`, timeout: 180000 })
  console.log('saved preset', id)
}

// Back to the default preset for the remaining shots.
await page.locator('[data-preset-id="chromaticCurrent"]').scrollIntoViewIfNeeded()
await page.locator('[data-preset-id="chromaticCurrent"]').click()
await page.waitForTimeout(1800)

// Variations dialog
await page.getByTestId('variations-btn').click()
await page.waitForTimeout(1200)
for (let i = 0; i < 60; i++) {
  if ((await page.locator('.variation-thumb img').count()) >= 4) break
  await page.waitForTimeout(500)
}
await page.waitForTimeout(700)
await page.screenshot({ path: 'docs/screenshots/variations.png' })
console.log('saved variations.png')
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

// Layers stack with a particle overlay
await page.locator('[data-inspector-tab="layers"]').click()
await page.getByTestId('add-layer-btn').click()
await page.locator('[data-add-preset="particleConstellation"]').click()
await page.waitForTimeout(2600)
await page.screenshot({ path: 'docs/screenshots/layers-stack.png' })
console.log('saved layers-stack.png')

// Fullscreen preview on the layered artwork
await page.getByTestId('fullscreen-btn').click()
await page.waitForTimeout(1800)
await page.screenshot({ path: 'docs/screenshots/fullscreen.png' })
console.log('saved fullscreen.png')
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

// 1280 × 720 check screenshot
await page.setViewportSize({ width: 1280, height: 720 })
await page.waitForTimeout(1500)
await page.screenshot({ path: 'docs/screenshots/studio-1280x720.png' })
console.log('saved studio-1280x720.png')

console.log(errors.length ? `CONSOLE ERRORS:\n${errors.join('\n')}` : 'no console errors')
await browser.close()
