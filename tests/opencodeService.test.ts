import { afterEach, describe, expect, it } from 'vitest'
import {
  discoverLocalService,
  friendlyOpenCodeError,
  isFreeServiceModel,
  mapServiceModels,
  OPENCODE_NOT_RUNNING,
  serviceModelTags,
  serviceProviderLabel,
  type RawServiceModel,
} from '../server/opencode/localservice'

function model(over: Partial<RawServiceModel> & { id: string; providerID: string }): RawServiceModel {
  return {
    name: over.id,
    type: 'chat',
    status: 'active',
    enabled: true,
    variants: [],
    cost: [{ input: 1, output: 2 }],
    ...over,
  }
}

describe('friendlyOpenCodeError', () => {
  it('explains API-credit models vs the OpenCode Go subscription', () => {
    const raw =
      'This model is from OpenCode API, which is billed from your balance, not your Go subscription. Your balance is empty. Switch to an OpenCode Go model, or add balance: https://opencode.ai/console/example/billing?credits=1'
    const msg = friendlyOpenCodeError(new Error(raw))
    expect(msg).toMatch(/not an OpenCode Go subscription/)
    expect(msg).toMatch(/OpenCode Go \(subscription\)/)
    expect(msg).not.toMatch(/balance is empty\. Switch/)
  })

  it('explains free usage limits and training opt-in requirements', () => {
    expect(friendlyOpenCodeError(new Error('Free usage limit reached. Free models work in OpenCode'))).toMatch(/usage limit/)
    expect(
      friendlyOpenCodeError(
        new Error('Every provider serving this model trains on request data. Turn on "Allow paid endpoints that train on request data"'),
      ),
    ).toMatch(/privacy settings/)
  })

  it('maps network failures to a clear OpenCode-not-reachable message and keeps specific errors', () => {
    expect(friendlyOpenCodeError(new Error('fetch failed'))).toBe(OPENCODE_NOT_RUNNING)
    expect(friendlyOpenCodeError(new Error('connect ECONNREFUSED 127.0.0.1:4096'))).toBe(OPENCODE_NOT_RUNNING)
    expect(friendlyOpenCodeError('socket hang up')).toBe(OPENCODE_NOT_RUNNING)
    expect(friendlyOpenCodeError(new Error('Something specific broke'))).toBe('Something specific broke')
    expect(friendlyOpenCodeError(null)).toBe('Unknown error')
  })
})

describe('local service model mapping', () => {
  it('labels providers and tags models like the OpenCode app does', () => {
    expect(serviceProviderLabel('opencode-go')).toBe('OpenCode Go (subscription)')
    expect(serviceProviderLabel('opencode')).toMatch(/^OpenCode API \(credits \/ free/)
    expect(serviceProviderLabel('anthropic')).toBe('anthropic')

    const paidGo = model({ id: 'go', providerID: 'opencode-go' })
    const free = model({ id: 'free', providerID: 'opencode', cost: [{ input: 0, output: 0 }] })
    const credits = model({ id: 'credits', providerID: 'opencode', status: 'beta' })
    expect(isFreeServiceModel(free)).toBe(true)
    expect(isFreeServiceModel(paidGo)).toBe(false)
    expect(isFreeServiceModel(model({ id: 'x', providerID: 'x', cost: [] }))).toBe(false)
    expect(serviceModelTags(paidGo)).toEqual([])
    expect(serviceModelTags(free)).toEqual(['beta', 'free'].filter((t) => t !== 'beta'))
    expect(serviceModelTags(model({ id: 'f2', providerID: 'opencode', status: 'beta', cost: [{ input: 0, output: 0 }] }))).toEqual([
      'beta',
      'free',
    ])
    expect(serviceModelTags(credits)).toEqual(['beta', 'API credits'])
  })

  it('filters unusable models and maps names, variants and default', () => {
    const raw: RawServiceModel[] = [
      model({ id: 'fake-go', providerID: 'opencode-go', name: 'Fake Go Model', variants: [{ id: 'low' }, { id: 'high' }], experimental: { defaultVariant: 'low' } }),
      model({ id: 'fake-free', providerID: 'opencode', name: 'Fake Free Model', cost: [{ input: 0, output: 0 }] }),
      model({ id: 'fake-old', providerID: 'opencode-go', status: 'deprecated' }),
      model({ id: 'fake-off', providerID: 'opencode-go', enabled: false }),
      model({ id: 'fake-embed', providerID: 'opencode', type: 'embedding' }),
      model({ id: 'unnamed', providerID: 'other', name: '   ' }),
    ]
    const mapped = mapServiceModels(raw, raw[0])
    expect(mapped.models.map((m) => m.modelID)).toEqual(['fake-go', 'fake-free', 'unnamed'])
    const go = mapped.models.find((m) => m.modelID === 'fake-go')!
    expect(go).toMatchObject({
      providerID: 'opencode-go',
      label: 'Fake Go Model',
      providerName: 'OpenCode Go (subscription)',
      tags: [],
      variants: ['low', 'high'],
      defaultVariant: 'low',
    })
    expect(mapped.models.find((m) => m.modelID === 'unnamed')!.label).toBe('unnamed')
    expect(mapped.defaultModel?.modelID).toBe('fake-go')
  })

  it('falls back to an active model (or the first model) when no default is reported', () => {
    const raw = [
      model({ id: 'a', providerID: 'x', status: 'beta' }),
      model({ id: 'b', providerID: 'y', status: 'active' }),
    ]
    expect(mapServiceModels(raw, null).defaultModel?.modelID).toBe('b')
    const noActive = [model({ id: 'a', providerID: 'x', status: 'beta' }), model({ id: 'b', providerID: 'y', status: 'beta' })]
    expect(mapServiceModels(noActive, null).defaultModel?.modelID).toBe('a')
    expect(mapServiceModels([], null)).toEqual({ models: [], defaultModel: null })
    expect(mapServiceModels(null, undefined)).toEqual({ models: [], defaultModel: null })
  })

  it('includes a reported default model that was not part of the chat list (unless disabled/deprecated)', () => {
    const raw = [model({ id: 'a', providerID: 'x' })]
    const defaultOnly = model({ id: 'special', providerID: 'opencode-go', name: 'Special Default' })
    const mapped = mapServiceModels(raw, defaultOnly)
    expect(mapped.models.map((m) => m.modelID)).toEqual(['a', 'special'])
    expect(mapped.defaultModel?.modelID).toBe('special')
    expect(mapped.defaultModel?.label).toBe('Special Default')

    const deprecated = mapServiceModels(raw, model({ id: 'old', providerID: 'opencode-go', status: 'deprecated' }))
    expect(deprecated.models.map((m) => m.modelID)).toEqual(['a'])
    expect(deprecated.defaultModel?.modelID).toBe('a')
  })
})

describe('discoverLocalService', () => {
  const prev = process.env.LUMADISPLAY_OPENCODE_SERVICE_FILE
  afterEach(() => {
    if (prev === undefined) delete process.env.LUMADISPLAY_OPENCODE_SERVICE_FILE
    else process.env.LUMADISPLAY_OPENCODE_SERVICE_FILE = prev
  })

  it('returns null when no registration file exists', async () => {
    process.env.LUMADISPLAY_OPENCODE_SERVICE_FILE = 'e2e-artifacts/definitely-missing/opencode/service.json'
    await expect(discoverLocalService()).resolves.toBeNull()
  })
})
