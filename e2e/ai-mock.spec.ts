import { test, expect, type Page } from '@playwright/test'

// These tests run against the local bridge started with LUMADISPLAY_AI_MODE=mock.
// The UI must clearly label simulated responses as coming from the mock provider.

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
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

async function openAi(page: Page) {
  await page.locator('[data-inspector-tab="ai"]').click()
  await expect(page.getByTestId('ai-panel')).toBeVisible()
  await expect(page.getByTestId('ai-status-title')).toContainText('Mock provider', { timeout: 15_000 })
}

test.describe('AI assistant with the development mock provider', () => {
  test('create → draft preview → discard → regenerate → apply → undo', async ({ page }) => {
    test.setTimeout(120_000)
    const errors = collectErrors(page)
    await waitForStudio(page)
    await openAi(page)
    await expect(page.locator('.ai-status-detail')).toContainText(/simulated/i)

    await page.locator('[data-ai-mode="create"]').click()
    await page.getByTestId('ai-prompt').fill('Slow aurora ribbons, mostly teal and violet, with a quiet dark centre')
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-draft')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('ai-draft')).toContainText('Mock · simulated')
    await expect(page.locator('.stage-bar.is-ai')).toBeVisible()
    await expect(page.locator('.ai-draft-title')).not.toHaveText('Chromatic Current')
    const draftTitle = (await page.locator('.ai-draft-title').innerText()).trim()
    expect(draftTitle.length).toBeGreaterThan(2)
    // Canvas is previewing the draft (compare overlay active in store): project is not changed yet.
    await expect(page.locator('.stage-chip-title')).toHaveCount(0)
    await expect(page.getByTestId('undo-btn')).toBeDisabled()

    // Discard restores the original view without adding history.
    await page.getByTestId('ai-discard').click()
    await expect(page.getByTestId('ai-draft')).toHaveCount(0)
    await expect(page.locator('.stage-bar.is-ai')).toHaveCount(0)
    await expect(page.locator('.stage-chip-title')).toHaveText('Chromatic Current')
    await expect(page.getByTestId('undo-btn')).toBeDisabled()

    // Generate again and apply.
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-draft')).toBeVisible({ timeout: 20_000 })
    await page.getByTestId('ai-apply').click()
    await expect(page.getByTestId('ai-draft')).toHaveCount(0)
    await expect(page.locator('.stage-chip-title')).toHaveText(draftTitle)
    await expect(page.getByTestId('undo-btn')).toBeEnabled()

    // Undo returns to Chromatic Current.
    await page.getByTestId('undo-btn').click()
    await expect(page.locator('.stage-chip-title')).toHaveText('Chromatic Current')
    await expect(page.getByTestId('redo-btn')).toBeEnabled()
    expect(errors, errors.join('\n')).toEqual([])
  })

  test('modify keeps locked controls, advises only the selected layer and previews the change', async ({ page }) => {
    test.setTimeout(120_000)
    await waitForStudio(page)

    // Set up locks on the selected layer: ribbons=7, lock ribbons, palette and seed.
    await page.getByTestId('play-btn').click()
    const ribbons = page.locator('[data-param-input="ribbons"]')
    await ribbons.fill('7')
    await ribbons.press('Enter')
    await page.locator('[data-param-select="paletteId"]').selectOption('glacier-silk')
    await page.locator('[data-lock="ribbons"]').click()
    await page.locator('[data-lock="paletteId"]').click()
    await page.locator('[data-lock="seed"]').click()
    const seedBefore = await page.locator('[data-seed-input]').inputValue()

    await openAi(page)
    await page.locator('[data-ai-mode="modify"]').click()
    await expect(page.locator('.ai-context-chip')).toContainText('Chromatic Current')
    await expect(page.locator('.ai-context-chip')).toContainText('3 locked controls preserved')
    await page.getByTestId('ai-prompt').fill('Make the motion slower and more delicate, keep the current palette')
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-draft')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.draft-changes li').first()).toBeVisible()
    await expect(page.locator('.draft-changes')).not.toContainText('ribbons')
    await expect(page.locator('.draft-changes')).not.toContainText('paletteId')
    await expect(page.locator('.draft-changes')).not.toContainText('seed')
    await page.getByTestId('ai-apply').click()
    await expect(page.getByTestId('ai-draft')).toHaveCount(0)

    // Locked values are intact after applying; unlocked values changed.
    await page.locator('[data-inspector-tab="controls"]').click()
    await expect(page.locator('[data-param-input="ribbons"]')).toHaveValue('7')
    await expect(page.locator('[data-param-select="paletteId"]')).toHaveValue('glacier-silk')
    await expect(page.locator('[data-seed-input]')).toHaveValue(seedBefore)
    await expect(page.locator('.layer-card, .controls-panel')).toBeVisible()
  })

  test('variations mode drafts four previews and applies a chosen one; explain and directions reply in text', async ({ page }) => {
    test.setTimeout(150_000)
    await waitForStudio(page)
    await openAi(page)

    await page.locator('[data-ai-mode="variation"]').click()
    await page.getByTestId('ai-prompt').fill('More organic, with different symmetry and density')
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-draft')).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('.draft-variation')).toHaveCount(4)
    await expect.poll(async () => page.locator('.draft-variation-thumb img').count(), { timeout: 45_000 }).toBe(4)

    await page.locator('[data-variation-index="2"]').click()
    await expect(page.locator('[data-variation-index="2"]')).toHaveAttribute('aria-checked', 'true')
    await expect(page.locator('.stage-bar.is-ai')).toContainText('variation 3')
    await page.getByTestId('ai-apply').click()
    await expect(page.getByTestId('ai-draft')).toHaveCount(0)
    await expect(page.getByTestId('undo-btn')).toBeEnabled()

    // Explain → plain-text reply in the conversation log.
    await page.locator('[data-ai-mode="explain"]').click()
    await page.getByTestId('ai-example').click()
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-messages')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.ai-msg-assistant').last()).toContainText(/composition|layer/i)

    // Directions → three concrete suggestions.
    await page.locator('[data-ai-mode="directions"]').click()
    await page.getByTestId('ai-example').click()
    await page.getByTestId('ai-generate').click()
    await expect(page.locator('.ai-msg-assistant')).toHaveCount(2, { timeout: 20_000 })
    await expect(page.locator('.ai-msg-assistant').last()).toContainText(/direction/i)
  })

  test('snapshots: create, rename, compare, exit, apply, restore and persist across reload', async ({ page }) => {
    test.setTimeout(150_000)
    const errors = collectErrors(page)
    await waitForStudio(page)
    await page.getByTestId('play-btn').click()

    // Compose a distinct state and snapshot it.
    await page.locator('[data-param-select="paletteId"]').selectOption('aurora-jade')
    await page.locator('[data-param-input="ribbons"]').fill('8')
    await page.locator('[data-param-input="ribbons"]').press('Enter')
    await page.getByTestId('snapshot-btn').click()
    await expect(page.locator('.toast-success').last()).toContainText(/Snapshot/i, { timeout: 10000 })
    await expect(page.locator('.icon-badge')).toHaveText('1')

    // Diverge from the snapshot.
    await page.locator('[data-param-input="ribbons"]').fill('4')
    await page.locator('[data-param-input="ribbons"]').press('Enter')

    await page.getByTestId('open-snapshots-btn').click()
    await expect(page.getByTestId('snapshots-modal')).toBeVisible()
    await expect(page.locator('.snapshot-card')).toHaveCount(1)
    await expect.poll(async () => page.locator('.snapshot-thumb img').count(), { timeout: 20_000 }).toBe(1)

    // Rename the snapshot.
    await page.locator('.snapshot-card button[aria-label^="Rename"]').click()
    await page.getByTestId('snapshot-rename-input').fill('Jade Flow')
    await page.getByTestId('snapshot-rename-input').press('Enter')
    await expect(page.locator('.snapshot-name')).toHaveText('Jade Flow')

    // Compare: canvas shows the snapshot, the project stays untouched.
    await page.getByTestId('snapshot-compare').click()
    await expect(page.getByTestId('snapshots-modal')).toBeHidden()
    await expect(page.locator('.stage-bar.compare-bar')).toContainText('Jade Flow')
    await expect(page.locator('[data-param-input="ribbons"]')).toHaveValue('4')
    await page.locator('.stage-bar.compare-bar button', { hasText: 'Exit compare' }).click()
    await expect(page.locator('.stage-bar.compare-bar')).toHaveCount(0)

    // Compare again and apply the snapshot version.
    await page.getByTestId('open-snapshots-btn').click()
    await page.getByTestId('snapshot-compare').click()
    await page.locator('.stage-bar.compare-bar button', { hasText: 'Apply this version' }).click()
    await expect(page.locator('.stage-bar.compare-bar')).toHaveCount(0)
    await expect(page.locator('[data-param-input="ribbons"]')).toHaveValue('8')
    await expect(page.locator('[data-param-select="paletteId"]')).toHaveValue('aurora-jade')

    // Diverge again, then restore from the snapshot list.
    await page.locator('[data-param-input="ribbons"]').fill('3')
    await page.locator('[data-param-input="ribbons"]').press('Enter')
    await page.getByTestId('open-snapshots-btn').click()
    await page.getByTestId('snapshot-restore').click()
    await expect(page.getByTestId('snapshots-modal')).toBeHidden()
    await expect(page.locator('[data-param-input="ribbons"]')).toHaveValue('8')
    await expect(page.locator('[data-param-select="paletteId"]')).toHaveValue('aurora-jade')

    // Snapshot survives a reload.
    await expect(page.getByTestId('save-status')).toContainText('Saved', { timeout: 10_000 })
    await page.reload()
    await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
    await expect(page.locator('.icon-badge')).toHaveText('1')
    await page.getByTestId('open-snapshots-btn').click()
    await expect(page.locator('.snapshot-name')).toHaveText('Jade Flow')
    await page.keyboard.press('Escape')
    expect(errors, errors.join('\n')).toEqual([])
  })
})
