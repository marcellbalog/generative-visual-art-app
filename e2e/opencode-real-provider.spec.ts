import { test, expect, type Page } from '@playwright/test'

// Runs the REAL OpenCode provider code path in the bridge (official @opencode-ai/sdk
// client, discovery, auth, sessions, prompt validation/repair) against a
// protocol-compatible fake OpenCode server (scripts/fake-opencode.mjs) that
// requires the basic-auth password "secret".
// The bridge must be started WITHOUT LUMADISPLAY_AI_MODE=mock.

async function waitForStudio(page: Page) {
  await page.goto('/')
  await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="stage-canvas"]') as HTMLCanvasElement | null
    return !!c && c.width > 100 && c.height > 100
  })
  await page.waitForTimeout(800)
}

test.describe('OpenCode provider path (fake protocol server)', () => {
  test('discovers server, handles password + wrong password, lists models and applies a generated recipe', async ({ page, request }) => {
    test.setTimeout(150_000)
    // Start from a clean bridge configuration.
    await request.post('http://127.0.0.1:8787/api/ai/config', { data: { serverUrl: null, password: null } })

    await waitForStudio(page)
    await page.locator('[data-inspector-tab="ai"]').click()
    await expect(page.getByTestId('ai-panel')).toBeVisible()
    await expect(page.getByTestId('ai-status-title')).toContainText('OpenCode needs a password', { timeout: 15_000 })
    await expect(page.getByTestId('ai-status-detail')).toContainText('requires a password')

    // Wrong password → truthful error.
    await page.getByTestId('ai-connection-toggle').click()
    await page.getByTestId('ai-server-password').fill('wrong-password')
    await page.getByTestId('ai-save-connection').click()
    await expect(page.getByTestId('ai-test-message')).toContainText(/rejected|password/i, { timeout: 15_000 })
    await expect(page.getByTestId('ai-status-title')).toContainText('needs a password')

    // Correct password → connected, models listed from the server inventory.
    await page.getByTestId('ai-server-password').fill('secret')
    await page.getByTestId('ai-save-connection').click()
    await expect(page.getByTestId('ai-status-title')).toContainText('OpenCode connected', { timeout: 15_000 })
    await expect(page.getByTestId('ai-test-message')).toContainText(/Connected to http:\/\/127\.0\.0\.1:4096/)
    const modelSelect = page.getByTestId('ai-model-select')
    await expect(modelSelect).toHaveValue('fake|fake-creative')
    await expect(modelSelect.locator('option')).toContainText(['Fake OpenCode Provider · Fake Creative', 'Fake OpenCode Provider · Fake Fast'])
    // The saved password is never echoed back into the password input or status payload.
    await expect(page.getByTestId('ai-server-password')).toHaveValue('')
    await expect(page.getByTestId('ai-server-password')).toHaveAttribute('placeholder', /saved/)

    // Generate a draft via the real provider path.
    await page.locator('[data-ai-mode="create"]').click()
    await page.getByTestId('ai-prompt').fill('A glossy liquid silk study in cool glacier tones')
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-draft')).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('.ai-draft-title')).toHaveText('Fake OpenCode Silk')
    await expect(page.locator('.ai-draft-provider')).toContainText('OpenCode')
    await expect(page.locator('.ai-draft-provider')).not.toContainText('Mock')
    await expect(page.locator('.ai-draft')).not.toContainText('simulated')
    // Preview is showing; nothing applied yet.
    await expect(page.locator('.stage-chip-title')).toHaveCount(0)

    await page.getByTestId('ai-apply').click()
    await expect(page.locator('.stage-chip-title')).toHaveText('Fake OpenCode Silk')
    // Recipe actually contains the validated AI layers: Liquid Silk, Cool palette.
    await page.locator('[data-inspector-tab="controls"]').click()
    await expect(page.locator('.layer-editor-name')).toHaveText('Liquid Silk')
    await expect(page.locator('[data-param-select="paletteId"]')).toHaveValue('glacier-silk')
    await expect(page.locator('[data-param-input="gloss"]')).toHaveValue('1.1')

    // Undo restores the original composition.
    await page.getByTestId('undo-btn').click()
    await expect(page.locator('.stage-chip-title')).toHaveText('Chromatic Current')
  })

  test('modify previews a targeted edit on the selected layer and explain returns plain text', async ({ page }) => {
    test.setTimeout(150_000)
    await waitForStudio(page)
    await page.locator('[data-inspector-tab="ai"]').click()
    await expect(page.getByTestId('ai-status-title')).toContainText('OpenCode connected', { timeout: 15_000 })

    // Modify mode → fake provider returns a patch for the selected layer.
    await page.locator('[data-ai-mode="modify"]').click()
    await page.getByTestId('ai-prompt').fill('Make the motion slower and more delicate')
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-draft')).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('.ai-draft-badge')).toContainText('Draft preview')
    await expect(page.locator('.ai-draft-provider')).toContainText('OpenCode')
    await expect(page.locator('.draft-changes')).toContainText('scale:')
    await expect(page.locator('.draft-changes')).toContainText('Seed:')
    await page.getByTestId('ai-apply').click()
    await page.locator('[data-inspector-tab="controls"]').click()
    await expect(page.locator('[data-param-input="scale"]')).toHaveValue('1.05')
    await expect(page.locator('[data-seed-input]')).toHaveValue('61001')

    // Explain mode → plain-text answer stored in the conversation log.
    await page.locator('[data-inspector-tab="ai"]').click()
    await page.locator('[data-ai-mode="explain"]').click()
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-messages')).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('.ai-msg-assistant').last()).toContainText(/composition|shader/i)
    await expect(page.locator('.ai-msg-assistant').last()).toContainText('Fake OpenCode test server')
  })
})
