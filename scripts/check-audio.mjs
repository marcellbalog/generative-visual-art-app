import { chromium } from '@playwright/test'
import fs from 'node:fs'

// Visual + functional audio-reactivity verification against the running dev server.
// Run: node scripts/check-audio.mjs   (dev server must be on http://localhost:5173)

fs.mkdirSync('docs/screenshots', { recursive: true })
fs.mkdirSync('e2e-artifacts/audio', { recursive: true })

function makeWav({ seconds = 3, sampleRate = 44100, frequency = 70, pulseHz = 2.5 } = {}) {
  const n = Math.round(seconds * sampleRate)
  const data = Buffer.alloc(44 + n * 2)
  data.write('RIFF', 0)
  data.writeUInt32LE(36 + n * 2, 4)
  data.write('WAVE', 8)
  data.write('fmt ', 12)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(sampleRate, 24)
  data.writeUInt32LE(sampleRate * 2, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate
    const pulse = Math.pow(Math.max(0, Math.sin(2 * Math.PI * pulseHz * t)), 6)
    const tone = Math.sin(2 * Math.PI * frequency * t) * 0.6 + Math.sin(2 * Math.PI * frequency * 3 * t) * 0.25 + Math.sin(2 * Math.PI * 900 * t) * 0.15
    const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1
    const v = Math.max(-1, Math.min(1, tone * (0.35 + 0.65 * pulse) + noise * 0.04))
    data.writeInt16LE(Math.round(v * 28000), 44 + i * 2)
  }
  return data
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', (m) => {
  if (m.type() !== 'error') return
  const t = m.text()
  if (/ReadPixels|GPU stall|GL Driver Message/i.test(t)) return
  errors.push(t.slice(0, 600))
})
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))

const results = {}
const frameShot = () => page.locator('[data-preview-frame]').screenshot({ timeout: 60000 })

await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
// Let the real-render thumbnail pass finish so it cannot stall element screenshots.
for (let i = 0; i < 240; i++) {
  if ((await page.locator('.preset-thumb img').count()) >= 25) break
  await page.waitForTimeout(250)
}
await page.waitForTimeout(1800)
// Hide the animated CSS hint dot so element screenshots only compare artwork pixels.
await page.addStyleTag({ content: '.interaction-hint{display:none !important}' })

// Pause the transport so any visible change must come from the music.
await page.getByTestId('play-btn').click()
await page.waitForTimeout(500)
await page.mouse.move(4, 4)
await page.waitForTimeout(900)
const stillA = await frameShot()

await page.getByTestId('audio-btn').click()
await page.waitForSelector('[data-testid="audio-modal"]')
await page.screenshot({ path: 'e2e-artifacts/audio/audio-modal-idle.png' })
results.systemButtonEnabled = await page.getByTestId('audio-start-system').isEnabled()
await page.getByTestId('audio-start-demo').click()
await page.waitForFunction(() => document.querySelector('[data-testid="audio-source-state"]')?.textContent?.includes('Built-in demo loop'), null, { timeout: 15000 })
results.demoState = (await page.getByTestId('audio-source-state').innerText()).trim()
await page.waitForTimeout(2400)

const meter = await page.evaluate(() => {
  const bars = [...document.querySelectorAll('.audio-bar-fill')].map((el) => parseFloat(el.style.height) || 0)
  return { bars, level: document.querySelector('.audio-level .mono')?.textContent, beatOpacity: document.querySelector('.audio-beat-dot')?.style.opacity }
})
results.meter = meter
await page.screenshot({ path: 'docs/screenshots/music-reactivity.png' })
await page.screenshot({ path: 'e2e-artifacts/audio/audio-modal-demo.png' })

await page.keyboard.press('Escape')
await page.mouse.move(4, 4)
await page.waitForTimeout(1300)
const stillB = await frameShot()
results.canvasChangedWhilePaused = Buffer.compare(stillA, stillB) !== 0

// Toggle reactivity OFF: with the transport paused the canvas must become static.
await page.getByTestId('audio-btn').click()
await page.getByTestId('audio-react-toggle').click()
await page.keyboard.press('Escape')
await page.mouse.move(4, 4)
await page.waitForTimeout(1200)
const off1 = await frameShot()
await page.waitForTimeout(600)
const off2 = await frameShot()
results.staticWhenReactivityOff = Buffer.compare(off1, off2) === 0

// Toggle back ON -> it should move again while paused.
await page.getByTestId('audio-btn').click()
await page.getByTestId('audio-react-toggle').click()
await page.keyboard.press('Escape')
await page.mouse.move(4, 4)
await page.waitForTimeout(1200)
const on1 = await frameShot()
await page.waitForTimeout(500)
const on2 = await frameShot()
results.reactsAgainWhenOn = Buffer.compare(on1, on2) !== 0

// Exercise every preset with live audio to ensure all audio-aware shaders compile and run.
const presets = ['chromaticCurrent', 'liquidSilk', 'nebulaBloom', 'auroraVeil', 'tidalInterference', 'kaleidoBloom', 'topographicReverie', 'particleConstellation', 'organicCells', 'gargantua', 'voltaicTempest', 'prismCathedral', 'hyperspace', 'infiniteBloom', 'fireworkFinale', 'sunforge', 'neonRain', 'abyssalDrift', 'clockworkCosmos', 'aetherium', 'infiniteDescent', 'stormChaser', 'murmuration', 'stellarMaelstrom', 'snowfall']
const slowPresets = new Set(['particleConstellation', 'infiniteBloom', 'neonRain', 'aetherium', 'murmuration', 'stellarMaelstrom', 'snowfall'])
for (const id of presets) {
  const card = page.locator(`[data-preset-id="${id}"]`)
  await card.scrollIntoViewIfNeeded()
  await card.click()
  await page.waitForTimeout(slowPresets.has(id) ? 2800 : 1400)
  if (id === 'tidalInterference' || id === 'particleConstellation' || id === 'liquidSilk' || id === 'gargantua' || id === 'voltaicTempest' || id === 'infiniteBloom' || id === 'fireworkFinale' || id === 'sunforge' || id === 'neonRain' || id === 'abyssalDrift' || id === 'clockworkCosmos' || id === 'aetherium' || id === 'infiniteDescent' || id === 'stormChaser' || id === 'murmuration' || id === 'stellarMaelstrom' || id === 'snowfall') {
    await page.locator('[data-preview-frame]').screenshot({ path: `e2e-artifacts/audio/reactive-${id}.png` })
  }
}
results.errorsAfterAllPresets = errors.length
await page.locator('[data-preset-id="chromaticCurrent"]').scrollIntoViewIfNeeded()
await page.locator('[data-preset-id="chromaticCurrent"]').click()
await page.waitForTimeout(900)
// Selecting a preset starts playback again; pause so any remaining motion can only come from audio.
if ((await page.getByTestId('play-btn').getAttribute('data-playing')) === 'true') {
  await page.getByTestId('play-btn').click()
}
await page.mouse.move(4, 4)
await page.waitForTimeout(900)

// Stop audio -> static again, meter drops.
await page.getByTestId('audio-btn').click()
await page.getByTestId('audio-stop-btn').click()
await page.waitForTimeout(700)
results.stateAfterStop = (await page.getByTestId('audio-source-state').innerText()).trim()
await page.keyboard.press('Escape')
await page.mouse.move(4, 4)
await page.waitForTimeout(1100)
const stop1 = await frameShot()
await page.waitForTimeout(500)
const stop2 = await frameShot()
results.staticAfterStop = Buffer.compare(stop1, stop2) === 0

// Audio file source via a generated WAV (decode -> play -> analyse).
await page.getByTestId('audio-btn').click()
await page.getByTestId('audio-file-input').setInputFiles({ name: 'pulse-test.wav', mimeType: 'audio/wav', buffer: makeWav() })
await page.waitForFunction(() => document.querySelector('[data-testid="audio-source-state"]')?.textContent?.includes('pulse-test.wav'), null, { timeout: 15000 })
await page.waitForTimeout(1400)
results.fileState = (await page.getByTestId('audio-source-state').innerText()).trim()
results.fileMeter = await page.evaluate(() => [...document.querySelectorAll('.audio-bar-fill')].map((el) => parseFloat(el.style.height) || 0))
results.filePlayButton = await page.getByTestId('audio-play-toggle').innerText()
// Pause the file via its control.
await page.getByTestId('audio-play-toggle').click()
await page.waitForTimeout(300)
results.fileStatePaused = (await page.getByTestId('audio-source-state').innerText()).trim()
await page.getByTestId('audio-play-toggle').click()
await page.waitForTimeout(300)
results.fileStateResumed = (await page.getByTestId('audio-source-state').innerText()).trim()
await page.getByTestId('audio-stop-btn').click()
await page.keyboard.press('Escape')

results.errors = errors
console.log(JSON.stringify(results, null, 1))
await browser.close()
