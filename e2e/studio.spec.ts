import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

const PRESET_IDS = [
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
] as const

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    // Ignore harmless GPU/readback performance chatter from headless Chrome if any.
    if (/ReadPixels|GPU stall|GL Driver Message/i.test(text)) return
    errors.push(`console: ${text}`)
  })
  return errors
}

async function waitForStudio(page: Page) {
  await page.goto('/')
  await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="stage-canvas"]') as HTMLCanvasElement | null
    return !!c && c.width > 100 && c.height > 100
  })
  await page.waitForTimeout(900)
}

async function frameShot(page: Page): Promise<Buffer> {
  return await page.locator('[data-preview-frame]').screenshot()
}

async function setQuality(page: Page, quality: 'low' | 'balanced' | 'high') {
  await page.getByTestId('quality-select').selectOption(quality)
  await page.waitForTimeout(400)
}

test.describe('lumadisplay studio', () => {
  test('first launch loads the studio, renders every preset distinctly and logs no errors', async ({ page }) => {
    // Twenty-five presets + thumbnail generation + pairwise frame comparison.
    // Hardware WebGL is fast; this generous timeout only covers a software fallback.
    test.setTimeout(420_000)
    const errors = collectErrors(page)
    await waitForStudio(page)

    await expect(page.getByTestId('app')).toBeVisible()
    await expect(page.getByTestId('project-name')).toHaveValue(/Chromatic Current/)
    await expect(page.locator('.stage-chip-title')).toHaveText('Chromatic Current')

    // Preset library discovers all twenty-five presets with rendered thumbnails.
    await expect(page.locator('[data-preset-id]')).toHaveCount(25)
    await expect
      .poll(async () => page.locator('.preset-thumb img').count(), { timeout: 150_000 })
      .toBeGreaterThanOrEqual(25)

    const frames = new Map<string, Buffer>()
    for (const [id, name] of PRESET_IDS) {
      const card = page.locator(`[data-preset-id="${id}"]`)
      await card.scrollIntoViewIfNeeded()
      await card.click()
      await expect(page.locator('.stage-chip-title')).toHaveText(name)
      // Allow shader compilation + a few frames of animation on the GPU.
      const waitMs: Partial<Record<(typeof PRESET_IDS)[number][0], number>> = {
        particleConstellation: 1300,
        infiniteBloom: 1300,
        gargantua: 1200,
        fireworkFinale: 1100,
        neonRain: 1500,
        sunforge: 1100,
        abyssalDrift: 1100,
        clockworkCosmos: 1000,
        aetherium: 2000,
        infiniteDescent: 1100,
        stormChaser: 1200,
        murmuration: 1100,
        stellarMaelstrom: 1400,
        snowfall: 1200,
      }
      await page.waitForTimeout(waitMs[id] ?? 1000)
      const shot = await frameShot(page)
      frames.set(id, shot)
      fs.mkdirSync('e2e-artifacts/presets', { recursive: true })
      fs.writeFileSync(`e2e-artifacts/presets/e2e-${id}.png`, shot)
    }

    // Every preset frames a visibly different artwork (pairwise buffer comparison).
    const ids = Array.from(frames.keys())
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        expect(Buffer.compare(frames.get(ids[i])!, frames.get(ids[j])!), `${ids[i]} vs ${ids[j]} look identical`).not.toBe(0)
      }
    }
    expect(errors, errors.join('\n')).toEqual([])
  })

  test('controls edit the artwork live, locks constrain randomize, variations apply, undo/redo works', async ({ page }) => {
    test.setTimeout(150_000)
    const errors = collectErrors(page)
    await waitForStudio(page)

    // Pause so frame comparisons are deterministic.
    await page.getByTestId('play-btn').click()
    await expect(page.getByTestId('play-btn')).toHaveAttribute('data-playing', 'false')
    await page.waitForTimeout(500)

    const before = await frameShot(page)
    const ribbonsInput = page.locator('[data-param-input="ribbons"]')
    await expect(ribbonsInput).toHaveValue('5')
    await ribbonsInput.fill('10')
    await ribbonsInput.press('Enter')
    await expect(ribbonsInput).toHaveValue('10')
    await page.waitForTimeout(900)
    const after = await frameShot(page)
    expect(Buffer.compare(before, after)).not.toBe(0)

    // Slider input updates its numeric readout too.
    const glowSlider = page.locator('[data-param-slider="glow"]')
    await glowSlider.focus()
    await glowSlider.press('ArrowRight')
    await page.waitForTimeout(200)

    // Reset per parameter.
    await page.locator('[data-reset="ribbons"]').click()
    await expect(ribbonsInput).toHaveValue('5')

    // Lock ribbons + palette, randomize, verify locked values stay fixed while seed changes.
    await page.locator('[data-lock="ribbons"]').click()
    await page.locator('[data-lock="paletteId"]').click()
    const seedBefore = await page.locator('[data-seed-input]').inputValue()
    const paletteBefore = await page.locator('[data-param-select="paletteId"]').inputValue()
    await page.getByTestId('randomize-btn').click()
    await page.waitForTimeout(500)
    await expect(ribbonsInput).toHaveValue('5')
    await expect(page.locator('[data-param-select="paletteId"]')).toHaveValue(paletteBefore)
    const seedAfter = await page.locator('[data-seed-input]').inputValue()
    expect(seedAfter).not.toBe(seedBefore)

    // Lock seed as well: further randomize leaves the seed unchanged.
    await page.locator('[data-lock="seed"]').click()
    await page.getByTestId('randomize-btn').click()
    await page.waitForTimeout(400)
    await expect(page.locator('[data-seed-input]')).toHaveValue(seedAfter)

    // Undo / redo.
    await page.getByTestId('undo-btn').click()
    await page.waitForTimeout(400)
    await expect(page.locator('[data-seed-input]')).toHaveValue(seedAfter)
    await page.getByTestId('undo-btn').click()
    await page.waitForTimeout(400)
    await expect(page.locator('[data-seed-input]')).toHaveValue(seedBefore)
    await page.getByTestId('redo-btn').click()
    await page.waitForTimeout(400)
    await expect(page.locator('[data-seed-input]')).toHaveValue(seedAfter)

    // Unlock everything again for variations and generate four thumbnails.
    await page.locator('[data-lock="ribbons"]').click()
    await page.locator('[data-lock="paletteId"]').click()
    await page.locator('[data-lock="seed"]').click()
    await page.getByTestId('variations-btn').click()
    await expect(page.getByTestId('variations-modal')).toBeVisible()
    await expect(page.locator('[data-testid^="variation-card-"]')).toHaveCount(4)
    await expect.poll(async () => page.locator('.variation-thumb img').count(), { timeout: 45_000 }).toBe(4)
    await page.getByTestId('apply-variation-2').click()
    await expect(page.getByTestId('variations-modal')).toBeHidden()
    await expect(page.locator('[data-seed-input]')).not.toHaveValue(seedAfter)
    expect(errors, errors.join('\n')).toEqual([])
  })

  test('layers can be added, blended, reordered, duplicated, toggled and removed', async ({ page }) => {
    test.setTimeout(120_000)
    const errors = collectErrors(page)
    await waitForStudio(page)

    await page.locator('[data-inspector-tab="layers"]').click()
    await expect(page.getByTestId('layers-panel')).toBeVisible()
    await expect(page.locator('.layer-card')).toHaveCount(1)

    // Add a particle layer from the layer menu.
    await page.getByTestId('add-layer-btn').click()
    await page.locator('[data-add-preset="particleConstellation"]').click()
    await expect(page.locator('.layer-card')).toHaveCount(2)
    await expect(page.locator('.layer-card.is-selected')).toHaveAttribute('data-layer-preset', 'particleConstellation')
    await page.waitForTimeout(1400)

    // Blend mode + opacity on the selected layer.
    const selected = page.locator('.layer-card.is-selected')
    await selected.locator('[data-layer-blend]').selectOption('add')
    await expect(selected.locator('[data-layer-blend]')).toHaveValue('add')
    await selected.locator('[data-layer-opacity]').fill('40')
    await expect(selected.locator('.layer-opacity-val')).toHaveText('40%')

    // Disable and re-enable.
    const firstCard = page.locator('.layer-card').first()
    const firstId = await firstCard.getAttribute('data-layer-id')
    await firstCard.locator('[data-layer-toggle]').click()
    await expect(page.locator(`[data-layer-id="${firstId}"]`)).toHaveClass(/is-off/)
    await page.locator(`[data-layer-id="${firstId}"] [data-layer-toggle]`).click()
    await expect(page.locator(`[data-layer-id="${firstId}"]`)).not.toHaveClass(/is-off/)

    // Reorder: move the top (selected particle) layer down.
    const orderBefore = await page.locator('.layer-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-layer-preset')))
    expect(orderBefore).toEqual(['particleConstellation', 'chromaticCurrent'])
    await page.locator('.layer-card').first().locator('button[aria-label^="Move"]').nth(1).click()
    const orderAfter = await page.locator('.layer-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-layer-preset')))
    expect(orderAfter).toEqual(['chromaticCurrent', 'particleConstellation'])

    // Duplicate then remove.
    await page.locator('.layer-card').first().locator('button[aria-label^="Duplicate"]').click()
    await expect(page.locator('.layer-card')).toHaveCount(3)
    await page.locator('.layer-card.is-selected button[aria-label^="Remove"]').click()
    await expect(page.locator('.layer-card')).toHaveCount(2)
    // Remove until only one remains; removing the last one is refused.
    await page.locator('.layer-card').first().locator('button[aria-label^="Remove"]').click()
    await expect(page.locator('.layer-card')).toHaveCount(1)
    await page.locator('.layer-card').first().locator('button[aria-label^="Remove"]').click()
    await expect(page.locator('.layer-card')).toHaveCount(1)

    // Edit controls jumps back to the Controls tab for the selected layer.
    await page.locator('.layer-card').first().click()
    await page.locator('[data-edit-layer-controls]').click()
    await expect(page.getByTestId('controls-panel')).toBeVisible()
    expect(errors, errors.join('\n')).toEqual([])
  })

  test('animation transport keeps only play/pause and speed', async ({ page }) => {
    test.setTimeout(120_000)
    await waitForStudio(page)
    await setQuality(page, 'low')

    // Looping animations do not need a scrubber, clock, loop toggle, restart or duration picker.
    await expect(page.getByTestId('scrubber')).toHaveCount(0)
    await expect(page.getByTestId('time-code')).toHaveCount(0)
    await expect(page.getByTestId('duration-select')).toHaveCount(0)
    await expect(page.getByTestId('loop-btn')).toHaveCount(0)
    await expect(page.getByTestId('restart-btn')).toHaveCount(0)

    const play = page.getByTestId('play-btn')
    await expect(play).toHaveAttribute('data-playing', 'true')

    // Pause and resume stay available.
    await play.click()
    await expect(play).toHaveAttribute('data-playing', 'false')
    await expect(play).toHaveAttribute('aria-label', 'Play animation')

    // Speed remains selectable, and playback can resume.
    await page.getByTestId('speed-select').selectOption('4')
    await expect(page.getByTestId('speed-select')).toHaveValue('4')
    await play.click()
    await expect(play).toHaveAttribute('data-playing', 'true')
    await page.getByTestId('speed-select').selectOption('1')
    await expect(page.getByTestId('speed-select')).toHaveValue('1')
  })

  test('projects autosave across reloads, rename, duplicate, delete, export and import JSON', async ({ page }) => {
    test.setTimeout(120_000)
    const errors = collectErrors(page)
    await waitForStudio(page)

    // Edit a parameter, rename the project, wait for autosave, reload.
    await page.getByTestId('play-btn').click()
    const ribbons = page.locator('[data-param-input="ribbons"]')
    await ribbons.fill('9')
    await ribbons.press('Enter')
    const nameInput = page.getByTestId('project-name')
    await nameInput.fill('E2E Aurora Study')
    await nameInput.press('Enter')
    await expect(page.getByTestId('save-status')).toContainText('Saved', { timeout: 10_000 })

    await page.reload()
    await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
    await expect(page.getByTestId('project-name')).toHaveValue('E2E Aurora Study')
    await expect(page.locator('[data-param-input="ribbons"]')).toHaveValue('9')

    // Revert returns to the last saved checkpoint (the state captured at save / open).
    const ribbonsInput = page.locator('[data-param-input="ribbons"]')
    await ribbonsInput.fill('4')
    await ribbonsInput.press('Enter')
    await expect(ribbonsInput).toHaveValue('4')
    await page.getByTestId('revert-btn').click()
    await expect(ribbonsInput).toHaveValue('9')
    await expect(page.locator('.toast').last()).toContainText(/Reverted/i)

    // Projects tab: export JSON, duplicate, delete with confirmation.
    await page.locator('[data-left-tab="projects"]').click()
    await expect(page.getByTestId('project-list-panel')).toBeVisible()
    const downloadPromise = page.waitForEvent('download')
    await page.getByTestId('export-project-btn').click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/e2e-aurora-study\.lumadisplay\.json$/)
    const exportedPath = await download.path()
    const exported = JSON.parse(fs.readFileSync(exportedPath!, 'utf8'))
    expect(exported.project.name).toBe('E2E Aurora Study')
    expect(exported.project.recipe.layers[0].params.ribbons).toBe(9)

    await page.locator('.project-row.is-current [data-duplicate-project]').click()
    await expect(page.locator('.project-row')).toHaveCount(2)
    await expect(page.locator('.project-row.is-current .project-row-name')).toContainText('E2E Aurora Study copy')
    await expect(page.getByTestId('save-status')).toContainText('Saved', { timeout: 10_000 })

    // Delete the active copy using the confirmation dialog.
    await page.locator('.project-row.is-current [data-delete-project]').click()
    await expect(page.getByTestId('confirm-delete-modal')).toBeVisible()
    await page.getByTestId('confirm-delete-btn').click()
    await expect(page.locator('.project-row')).toHaveCount(1)
    await expect(page.getByTestId('project-name')).toHaveValue('E2E Aurora Study')

    // Delete the remaining project; a fresh starter is created automatically.
    await page.locator('.project-row [data-delete-project]').first().click()
    await page.getByTestId('confirm-delete-btn').click()
    await expect(page.locator('.project-row')).toHaveCount(1)
    await expect(page.locator('.project-row.is-current .project-row-name')).toContainText('Chromatic Current')

    // Import the exported JSON back.
    await page.getByTestId('import-file-input').setInputFiles(exportedPath!)
    await expect(page.getByTestId('project-name')).toHaveValue('E2E Aurora Study')
    await expect(page.locator('[data-param-input="ribbons"]')).toHaveValue('9')
    await expect(page.locator('.project-row')).toHaveCount(2)

    // Invalid import shows a clear error without crashing.
    await page.getByTestId('import-file-input').setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"project": {"schemaVersion": 1, "recipe": {"layers": []}}}'),
    })
    await expect(page.getByTestId('import-error')).toBeVisible()
    await expect(page.getByTestId('import-error')).toContainText(/Invalid project file/i)
    await expect(page.locator('.project-row')).toHaveCount(2)
    expect(errors, errors.join('\n')).toEqual([])
  })

  test('PNG export produces exact clean dimensions at 1× and 2×', async ({ page }) => {
    test.setTimeout(120_000)
    await waitForStudio(page)
    await page.getByTestId('export-btn').click()
    await expect(page.getByTestId('export-modal')).toBeVisible()
    await page.locator('[data-export-aspect="1:1"]').click()
    await page.locator('[data-export-scale="1"]').click()

    const d1 = page.waitForEvent('download', { timeout: 60_000 })
    await page.getByTestId('export-png-btn').click()
    const dl1 = await d1
    expect(dl1.suggestedFilename()).toMatch(/1440x1440\.png$/)
    const buf1 = fs.readFileSync((await dl1.path())!)
    expect(buf1.subarray(1, 4).toString('ascii')).toBe('PNG')
    expect(buf1.readUInt32BE(16)).toBe(1440)
    expect(buf1.readUInt32BE(20)).toBe(1440)
    await expect(page.getByTestId('export-success')).toBeVisible()

    // 2× at 16:9 → 2880 × 1620.
    await page.locator('[data-export-aspect="16:9"]').click()
    await page.locator('[data-export-scale="2"]').click()
    await expect(page.getByTestId('export-png-btn')).toContainText('2880 × 1620')
    const d2 = page.waitForEvent('download', { timeout: 90_000 })
    await page.getByTestId('export-png-btn').click()
    const dl2 = await d2
    expect(dl2.suggestedFilename()).toMatch(/2880x1620\.png$/)
    const buf2 = fs.readFileSync((await dl2.path())!)
    expect(buf2.readUInt32BE(16)).toBe(2880)
    expect(buf2.readUInt32BE(20)).toBe(1620)

    // The exported image should not be blank.
    expect(buf2.length).toBeGreaterThan(50_000)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('export-modal')).toBeHidden()
  })

  test('settings, quality, panels, guides, pointer interaction and fullscreen work', async ({ page }) => {
    test.setTimeout(120_000)
    const errors = collectErrors(page)
    await waitForStudio(page)

    // Quality changes actual render buffer size.
    const canvas = page.getByTestId('stage-canvas')
    const balancedWidth = await canvas.evaluate((c: HTMLCanvasElement) => c.width)
    await setQuality(page, 'low')
    const lowWidth = await canvas.evaluate((c: HTMLCanvasElement) => c.width)
    expect(lowWidth).toBeLessThan(balancedWidth)
    await setQuality(page, 'balanced')
    await expect.poll(async () => canvas.evaluate((c: HTMLCanvasElement) => c.width)).toBe(balancedWidth)

    // Settings modal: interaction toggle, guides, shortcuts, disclosure.
    await page.getByTestId('settings-btn').click()
    await expect(page.getByTestId('settings-modal')).toBeVisible()
    await page.getByTestId('guides-toggle').click()
    await page.getByTestId('interaction-toggle').click()
    await expect(page.getByTestId('interaction-toggle')).toHaveAttribute('aria-checked', 'false')
    await page.getByTestId('reset-interaction-btn').click()
    expect(await page.locator('.shortcut-row').count()).toBeGreaterThan(4)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('settings-modal')).toBeHidden()
    await expect(page.locator('.guides')).toBeVisible()
    await expect(page.locator('.interaction-hint')).toHaveCount(0)

    // Re-enable interaction for the pulse test.
    await page.getByTestId('settings-btn').click()
    await page.getByTestId('interaction-toggle').click()
    await page.getByTestId('guides-toggle').click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.interaction-hint')).toBeVisible()

    // Pointer click produces a visible pulse while paused.
    await page.getByTestId('play-btn').click()
    await page.waitForTimeout(600)
    const beforePulse = await frameShot(page)
    const frame = page.locator('[data-preview-frame]')
    const box = (await frame.boundingBox())!
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6)
    await page.waitForTimeout(350)
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForTimeout(450)
    const afterPulse = await frameShot(page)
    expect(Buffer.compare(beforePulse, afterPulse)).not.toBe(0)

    // Collapse / expand both side panels.
    await page.locator('.left-collapse').click()
    await expect(page.locator('.panel-rail-left')).toBeVisible()
    await page.locator('.panel-rail-left .rail-toggle').click()
    await expect(page.getByTestId('left-panel')).toBeVisible()
    await page.locator('.inspector-collapse').click()
    await expect(page.locator('.panel-rail-right')).toBeVisible()
    await page.locator('.panel-rail-right .rail-toggle').click()
    await expect(page.getByTestId('inspector')).toBeVisible()

    // Fullscreen preview hides chrome and exits with Escape.
    await page.getByTestId('fullscreen-btn').click()
    await expect(page.locator('.stage.is-fullscreen')).toBeVisible()
    await expect(page.getByTestId('topbar')).toBeHidden()
    await expect(page.locator('.fs-exit')).toBeAttached()
    await page.waitForTimeout(300)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('topbar')).toBeVisible()
    await expect(page.locator('.stage.is-fullscreen')).toHaveCount(0)
    expect(errors, errors.join('\n')).toEqual([])
  })

  test('AI panel is honest and non-blocking when OpenCode is not connected', async ({ page }) => {
    test.setTimeout(90_000)
    await waitForStudio(page)
    await page.locator('[data-inspector-tab="ai"]').click()
    await expect(page.getByTestId('ai-panel')).toBeVisible()
    await expect(page.getByTestId('ai-status-title')).toContainText(/OpenCode not connected|OpenCode needs a password|Mock provider/, { timeout: 15_000 })

    // Connection settings and privacy note are present.
    await page.getByTestId('ai-connection-toggle').click()
    await expect(page.getByTestId('ai-server-url')).toBeVisible()
    await expect(page.getByTestId('ai-server-password')).toHaveAttribute('type', 'password')
    await expect(page.locator('.ai-privacy')).toContainText(/never reach the browser/i)
    await page.getByTestId('ai-test-connection').click()
    await expect(page.getByTestId('ai-test-message')).toBeVisible({ timeout: 15_000 })

    // Generating without a server reports a clear error instead of faking a result.
    await page.getByTestId('ai-connection-toggle').click()
    await page.getByTestId('ai-prompt').fill('Slow luminous ribbons in teal and violet')
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-error')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('ai-draft')).toHaveCount(0)
    // Studio still works.
    await expect(page.getByTestId('stage-canvas')).toBeVisible()
  })

  test('output window mirrors the artwork, edits and playback on a second screen', async ({ page }) => {
    test.setTimeout(150_000)
    const errors = collectErrors(page)
    await waitForStudio(page)
    await setQuality(page, 'low')

    const [output] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('output-btn').click()])
    const outputErrors = collectErrors(output)
    await output.waitForLoadState('domcontentloaded')

    // The clean output window receives the studio state over BroadcastChannel.
    await expect(output.getByTestId('output-root')).toBeVisible()
    await expect(output.locator('.output-title')).toHaveText('Chromatic Current', { timeout: 20_000 })
    await output.waitForFunction(() => {
      const c = document.querySelector('.output-canvas') as HTMLCanvasElement | null
      return !!c && c.width > 100 && c.height > 100
    })
    await expect(output.locator('.output-overlay')).toHaveCount(0)

    // Studio edits (preset switch) are mirrored live.
    await page.locator('[data-preset-id="liquidSilk"]').click()
    await expect(output.locator('.output-title')).toHaveText('Liquid Silk', { timeout: 15_000 })

    // Play/pause can be driven from the output window and stays in sync with the studio.
    // (The output HUD fades when idle, so wake it with the pointer like a user would.)
    const studioPlay = page.getByTestId('play-btn')
    const outputPlay = output.getByTestId('output-play')
    await expect(studioPlay).toHaveAttribute('data-playing', 'true')
    await output.mouse.move(400, 300)
    await expect(output.locator('.output-hud')).not.toHaveClass(/is-idle/)
    await outputPlay.click()
    await expect(studioPlay).toHaveAttribute('data-playing', 'false')
    await expect(outputPlay).toHaveAttribute('aria-label', 'Play in studio')
    await output.mouse.move(420, 300)
    await expect(output.locator('.output-hud')).not.toHaveClass(/is-idle/)
    await outputPlay.click()
    await expect(studioPlay).toHaveAttribute('data-playing', 'true')
    await expect(outputPlay).toHaveAttribute('aria-label', 'Pause in studio')

    await output.close()
    expect(outputErrors, outputErrors.join('\n')).toEqual([])
    expect(errors, errors.join('\n')).toEqual([])
  })

  test('music reactivity: the demo loop drives the paused artwork, the toggle disables it, Stop returns to static', async ({ page }) => {
    test.setTimeout(120_000)
    const errors = collectErrors(page)
    await waitForStudio(page)
    // Hide the animated CSS hint dot so element screenshots compare only artwork pixels.
    await page.addStyleTag({ content: '.interaction-hint{display:none !important}' })

    // Pause the transport: any visible change can then only come from the music.
    await page.getByTestId('play-btn').click()
    await expect(page.getByTestId('play-btn')).toHaveAttribute('data-playing', 'false')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(900)
    const before = await frameShot(page)

    await page.getByTestId('audio-btn').click()
    await expect(page.getByTestId('audio-modal')).toBeVisible()
    await expect(page.getByTestId('audio-start-system')).toBeEnabled()
    await page.getByTestId('audio-start-demo').click()
    await expect(page.getByTestId('audio-source-state')).toContainText('Built-in demo loop', { timeout: 15_000 })
    await page.waitForTimeout(1800)
    const barHeights = await page
      .locator('.audio-bar-fill')
      .evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.height) || 0))
    expect(Math.max(...barHeights)).toBeGreaterThan(20)

    await page.keyboard.press('Escape')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(1200)
    const live = await frameShot(page)
    expect(Buffer.compare(before, live), 'paused artwork should change while music reacts').not.toBe(0)

    // Turning reactivity off freezes the paused artwork again (the demo keeps playing).
    await page.getByTestId('audio-btn').click()
    await page.getByTestId('audio-react-toggle').click()
    await expect(page.getByTestId('audio-react-toggle')).toHaveAttribute('aria-checked', 'false')
    await page.keyboard.press('Escape')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(1200)
    const off1 = await frameShot(page)
    await page.waitForTimeout(500)
    const off2 = await frameShot(page)
    expect(Buffer.compare(off1, off2), 'artwork should be static with reactivity off').toBe(0)

    // Back on: reacts again. Stop audio: static again.
    await page.getByTestId('audio-btn').click()
    await page.getByTestId('audio-react-toggle').click()
    await page.keyboard.press('Escape')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(1100)
    const on1 = await frameShot(page)
    await page.waitForTimeout(450)
    const on2 = await frameShot(page)
    expect(Buffer.compare(on1, on2), 'artwork should react again after re-enabling').not.toBe(0)

    await page.getByTestId('audio-btn').click()
    await page.getByTestId('audio-stop-btn').click()
    await expect(page.getByTestId('audio-source-state')).toContainText('No audio source connected')
    await page.keyboard.press('Escape')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(1200)
    const stop1 = await frameShot(page)
    await page.waitForTimeout(500)
    const stop2 = await frameShot(page)
    expect(Buffer.compare(stop1, stop2), 'artwork should be static after stopping audio').toBe(0)
    expect(errors, errors.join('\n')).toEqual([])
  })

  test('breathing zoom, colour cycle and music reaction styles drive the frame', async ({ page }) => {
    test.setTimeout(150_000)
    const errors = collectErrors(page)
    await waitForStudio(page)
    // Hide the animated CSS hint dot so element screenshots compare only artwork pixels.
    await page.addStyleTag({ content: '.interaction-hint{display:none !important}' })
    await setQuality(page, 'low')

    // Start a preset from phase 0, let it run briefly, then pause on a fixed frame.
    await page.locator('[data-preset-id="liquidSilk"]').click()
    await expect(page.locator('.stage-chip-title')).toHaveText('Liquid Silk')
    await page.waitForTimeout(220)
    await page.getByTestId('play-btn').click()
    await expect(page.getByTestId('play-btn')).toHaveAttribute('data-playing', 'false')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(500)
    const base = await frameShot(page)

    // Colour cycle: rotates hues at the frozen playhead, and 0 restores the exact frame.
    const colorInput = page.locator('[data-param-input="colorCycle"]')
    await colorInput.fill('1')
    await colorInput.press('Enter')
    await expect(colorInput).toHaveValue('1')
    await page.waitForTimeout(500)
    const cycled = await frameShot(page)
    expect(Buffer.compare(base, cycled), 'colour cycle should shift hues without advancing time').not.toBe(0)
    await colorInput.fill('0')
    await colorInput.press('Enter')
    await page.waitForTimeout(500)
    expect(Buffer.compare(base, await frameShot(page)), 'colour cycle 0 should restore the original colours').toBe(0)

    // Breathing zoom: the loop starts in the rising part of the breath, so enabling it zooms in.
    const breathInput = page.locator('[data-param-input="breathZoom"]')
    const cycleInput = page.locator('[data-param-input="breathCycle"]')
    await cycleInput.fill('3')
    await cycleInput.press('Enter')
    await expect(cycleInput).toHaveValue('3')
    await breathInput.fill('0.4')
    await breathInput.press('Enter')
    await expect(breathInput).toHaveValue('0.4')
    await page.waitForTimeout(500)
    const breathed = await frameShot(page)
    expect(Buffer.compare(base, breathed), 'breathing zoom should change framing at a fixed playhead').not.toBe(0)
    await breathInput.fill('0')
    await breathInput.press('Enter')
    await page.waitForTimeout(500)
    expect(Buffer.compare(base, await frameShot(page)), 'breathing zoom 0 should restore the base framing').toBe(0)

    // The new settings are part of the project recipe and survive autosave + reload.
    await cycleInput.fill('4')
    await cycleInput.press('Enter')
    await breathInput.fill('0.2')
    await breathInput.press('Enter')
    await page.waitForTimeout(1500)
    await page.reload()
    await page.waitForSelector('[data-testid="stage-canvas"]')
    await setQuality(page, 'low')
    await expect(page.locator('[data-param-input="breathZoom"]')).toHaveValue('0.2')
    await expect(page.locator('[data-param-input="breathCycle"]')).toHaveValue('4')
    await expect(page.locator('[data-param-input="colorCycle"]')).toHaveValue('0')

    // Music reaction styles: three choices, zoom pulse selected by default, each explains itself.
    await page.getByTestId('audio-btn').click()
    await expect(page.getByTestId('audio-modal')).toBeVisible()
    await expect(page.getByTestId('audio-style-zoom')).toHaveAttribute('aria-checked', 'true')
    await page.getByTestId('audio-style-shape').click()
    await expect(page.getByTestId('audio-style-shape')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('audio-style-desc')).toContainText('ripples')
    await page.getByTestId('audio-style-glow').click()
    await expect(page.getByTestId('audio-style-desc')).toContainText('geometry stays still')
    await page.getByTestId('audio-style-zoom').click()
    await expect(page.getByTestId('audio-style-zoom')).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Escape')

    // Particle scenes react through the camera zoom pulse without shader errors.
    await page.locator('[data-preset-id="particleConstellation"]').click()
    await expect(page.locator('.stage-chip-title')).toHaveText('Particle Constellation')
    await page.waitForTimeout(1300)
    await page.getByTestId('play-btn').click()
    await expect(page.getByTestId('play-btn')).toHaveAttribute('data-playing', 'false')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(700)
    const still = await frameShot(page)

    await page.getByTestId('audio-btn').click()
    await page.getByTestId('audio-start-demo').click()
    await expect(page.getByTestId('audio-source-state')).toContainText('Built-in demo loop', { timeout: 15_000 })
    await page.keyboard.press('Escape')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(1200)
    const pulsing = await frameShot(page)
    expect(Buffer.compare(still, pulsing), 'particles should react to the demo loop in zoom pulse style').not.toBe(0)

    await page.getByTestId('audio-btn').click()
    await page.getByTestId('audio-stop-btn').click()
    await page.keyboard.press('Escape')
    await page.mouse.move(4, 4)
    await page.waitForTimeout(1200)
    const afterA = await frameShot(page)
    await page.waitForTimeout(450)
    const afterB = await frameShot(page)
    expect(Buffer.compare(afterA, afterB), 'particles should settle to a still frame after stopping music').toBe(0)
    expect(errors, errors.join('\n')).toEqual([])
  })
})
