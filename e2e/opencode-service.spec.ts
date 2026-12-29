import { test, expect, type Page } from '@playwright/test'

// Verifies the simple "OpenCode desktop app" integration path: the bridge discovers
// the local OpenCode background service through @opencode/client (Service.discover),
// lists chat models grouped by provider, and uses the stateless one-shot
// experimental.generate.text endpoint (no sessions, no tools).
//
// Runs against scripts/fake-opencode-service.mjs (protocol-compatible fake with a
// registration file and Basic auth) with FAKE_SERVICE_FLAKY=1 so the single repair
// retry is exercised too.

const FAKE_SERVICE = 'http://127.0.0.1:4097'

async function waitForStudio(page: Page) {
  await page.goto('/')
  await page.waitForSelector('[data-testid="stage-canvas"]', { timeout: 30000 })
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="stage-canvas"]') as HTMLCanvasElement | null
    return !!c && c.width > 100 && c.height > 100
  })
  await page.waitForTimeout(800)
}

test.describe('OpenCode app local service (@opencode/client path)', () => {
  test('discovers the service, groups models/variants and applies stateless one-shot generations with repair retry', async ({ page, request }) => {
    test.setTimeout(180_000)
    const recorded: string[] = []
    page.on('pageerror', (e) => recorded.push('pageerror: ' + e.message))
    page.on('console', (m) => {
      if (m.type() !== 'error') return
      if (/ReadPixels|GPU stall|GL Driver Message/i.test(m.text())) return
      recorded.push('console: ' + m.text().slice(0, 400))
    })

    await request.post(`${FAKE_SERVICE}/api/_debug/reset`)
    await waitForStudio(page)
    await page.locator('[data-inspector-tab="ai"]').click()
    await expect(page.getByTestId('ai-panel')).toBeVisible()

    // Status comes from the discovered local service, no URL/password needed.
    await expect(page.getByTestId('ai-status-title')).toHaveText('OpenCode connected', { timeout: 15_000 })
    await expect(page.getByTestId('ai-status-detail')).toContainText('Local OpenCode app v2.7.0')
    await expect(page.getByTestId('ai-status-detail')).toContainText('default model Fake Go Model')

    await page.getByTestId('ai-connection-toggle').click()
    await expect(page.getByTestId('ai-service-note')).toBeVisible()
    await expect(page.getByTestId('ai-service-note')).toContainText('no URL or password needed')
    await expect(page.getByTestId('ai-service-note')).toContainText('no sessions, no tools, no chat history')

    // Models grouped by provider; tags + filtering match the service catalogue.
    const modelSelect = page.getByTestId('ai-model-select')
    await expect(modelSelect).toHaveValue('opencode-go|fake-go')
    const groups = await modelSelect.locator('optgroup').evaluateAll((els) => els.map((e) => e.getAttribute('label')))
    expect(groups).toEqual(['OpenCode Go (subscription)', 'OpenCode API (credits / free — not Go)'])
    const optionValues = await modelSelect.locator('option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value))
    expect(optionValues).toContain('opencode-go|fake-go')
    expect(optionValues).toContain('opencode|fake-free')
    expect(optionValues).toContain('opencode|fake-credits')
    expect(optionValues).not.toContain('opencode-go|fake-old')
    expect(optionValues).not.toContain('opencode-go|fake-disabled')
    const optionTexts = await modelSelect.locator('option').allInnerTexts()
    expect(optionTexts.find((t) => t.startsWith('Fake Free Model'))).toContain('free')
    expect(optionTexts.find((t) => t.startsWith('Fake Credits Model'))).toContain('API credits')

    // Variant / effort picker for models that expose variants.
    const variantSelect = page.getByTestId('ai-variant-select')
    await expect(variantSelect).toBeVisible()
    expect(await variantSelect.locator('option').allInnerTexts()).toEqual(['Default', 'low', 'high'])
    await variantSelect.selectOption('high')

    // Create: first JSON reply is invalid (flaky service) → automatic repair turn → draft.
    await page.locator('[data-ai-mode="create"]').click()
    await page.getByTestId('ai-prompt').fill('A cool glossy liquid silk study')
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-draft')).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('.ai-draft-title')).toHaveText('Fake Service Silk')
    await expect(page.locator('.ai-draft-provider')).toContainText('OpenCode')
    await expect(page.locator('.ai-draft')).not.toContainText('simulated')

    let calls = (await (await request.get(`${FAKE_SERVICE}/api/_debug/requests`)).json()).requests as Array<{
      kind: string
      model: { providerID: string; id: string; variant: string | null }
      repair: boolean
      prompt: string
    }>
    const createCalls = calls.filter((c) => c.kind === 'create')
    expect(createCalls.length).toBeGreaterThanOrEqual(2)
    expect(createCalls[0].repair).toBe(false)
    expect(createCalls[createCalls.length - 1].repair).toBe(true)
    expect(createCalls[createCalls.length - 1].model).toEqual({ providerID: 'opencode-go', id: 'fake-go', variant: 'high' })
    // One-shot prompt carries the system instructions + catalog, and requests JSON only.
    expect(createCalls[0].prompt).toContain('APPROVED PRESETS')
    expect(createCalls[0].prompt).toContain('Respond with exactly this JSON shape')

    await page.getByTestId('ai-apply').click()
    await expect(page.locator('.stage-chip-title')).toHaveText('Fake Service Silk')
    await page.locator('[data-inspector-tab="controls"]').click()
    await expect(page.locator('.layer-editor-name')).toHaveText('Liquid Silk')
    await expect(page.locator('[data-param-select="paletteId"]')).toHaveValue('glacier-silk')
    await expect(page.locator('[data-param-input="gloss"]')).toHaveValue('1.1')
    await page.getByTestId('undo-btn').click()
    await expect(page.locator('.stage-chip-title')).toHaveText('Chromatic Current')

    // Modify: targeted edit for the selected layer.
    await page.locator('[data-inspector-tab="ai"]').click()
    await page.locator('[data-ai-mode="modify"]').click()
    await page.getByTestId('ai-prompt').fill('Make the motion a touch gentler')
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-draft')).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('.draft-changes')).toContainText('scale:')
    await expect(page.locator('.draft-changes')).toContainText('Seed:')
    await page.getByTestId('ai-apply').click()
    await page.locator('[data-inspector-tab="controls"]').click()
    await expect(page.locator('[data-param-input="scale"]')).toHaveValue('1.05')
    await expect(page.locator('[data-seed-input]')).toHaveValue('4242')

    calls = (await (await request.get(`${FAKE_SERVICE}/api/_debug/requests`)).json()).requests
    const modifyCalls = calls.filter((c) => c.kind === 'modify')
    expect(modifyCalls.length).toBeGreaterThanOrEqual(2)
    expect(modifyCalls[modifyCalls.length - 1].repair).toBe(true)

    // Explain: plain-text one-shot answer.
    await page.locator('[data-inspector-tab="ai"]').click()
    await page.locator('[data-ai-mode="explain"]').click()
    await page.getByTestId('ai-generate').click()
    await expect(page.getByTestId('ai-messages')).toBeVisible({ timeout: 25_000 })
    await expect(page.locator('.ai-msg-assistant').last()).toContainText('Fake OpenCode service')
    expect(recorded, recorded.join('\n')).toEqual([])
  })
})
