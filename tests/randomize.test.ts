import { describe, expect, it } from 'vitest'
import { PRESETS, requirePreset } from '../src/effects/registry'
import { createLayerFromPreset, createRecipeFromPreset } from '../src/effects/factory'
import { CURATED_PALETTES } from '../src/effects/palettes'
import { generateLocalVariations, mutateLayer, randomizeRecipe } from '../src/features/variations/engine'
import { sanitizeRecipe } from '../src/schemas/recipe'
import { Rng } from '../src/utils/rng'

describe('constrained randomization', () => {
  it('is deterministic for a given seed and changes the recipe', () => {
    const base = createRecipeFromPreset('chromaticCurrent')
    const a = randomizeRecipe(base, 20260101)
    const b = randomizeRecipe(base, 20260101)
    const c = randomizeRecipe(base, 20260102)
    expect(a).toEqual(b)
    expect(c).not.toEqual(a)
    expect(a).not.toEqual(base)
    expect(a.layers[0].seed).not.toBe(base.layers[0].seed)
  })

  it('never modifies locked numeric params, seed or palette', () => {
    const base = createRecipeFromPreset('liquidSilk')
    const layer = base.layers[0]
    layer.lockedParams = ['seed', 'scale', 'gloss', 'paletteId']
    for (let i = 1; i <= 30; i++) {
      const next = randomizeRecipe(base, i * 7919, { strength: 1, paletteChance: 1, forcePaletteChange: true })
      const nl = next.layers[0]
      expect(nl.seed).toBe(layer.seed)
      expect(nl.params.scale).toBe(layer.params.scale)
      expect(nl.params.gloss).toBe(layer.params.gloss)
      expect(nl.params.paletteId).toBe(layer.params.paletteId)
      expect(nl.params.palette).toEqual(layer.params.palette)
    }
  })

  it('respects a fully locked layer (identity mutation)', () => {
    const base = createRecipeFromPreset('organicCells')
    const l = base.layers[0]
    l.lockedParams = ['seed', ...requirePreset(l.presetId).params.map((d) => d.key)]
    const next = randomizeRecipe(base, 77, { strength: 1, paletteChance: 1, forcePaletteChange: true })
    expect(next.layers[0]).toEqual(l)
  })

  it('keeps every randomized value within its descriptor range and always valid', () => {
    for (const preset of PRESETS) {
      const base = createRecipeFromPreset(preset.id)
      for (let i = 0; i < 12; i++) {
        const next = randomizeRecipe(base, `${preset.id}-${i}`, { strength: 0.9, paletteChance: 0.8, forcePaletteChange: true })
        const layer = next.layers[0]
        for (const desc of preset.params) {
          const value = layer.params[desc.key]
          if (desc.type === 'number') {
            const n = value as number
            expect(Number.isFinite(n)).toBe(true)
            expect(n, `${preset.id}.${desc.key}`).toBeGreaterThanOrEqual(desc.min as number)
            expect(n, `${preset.id}.${desc.key}`).toBeLessThanOrEqual(desc.max as number)
          } else if (desc.type === 'select') {
            expect(desc.options?.map((o) => o.value)).toContain(String(value))
          } else if (desc.type === 'boolean') {
            expect(typeof value).toBe('boolean')
          }
        }
        const paletteId = layer.params.paletteId as string
        expect(CURATED_PALETTES.map((p) => p.id)).toContain(paletteId)
        const palette = layer.params.palette as string[]
        expect(palette).toEqual(CURATED_PALETTES.find((p) => p.id === paletteId)?.colors)
        expect(() => sanitizeRecipe(next), `${preset.id} variation ${i}`).not.toThrow()
      }
    }
  })

  it('keeps palette and its id consistent when palette selection is unlocked', () => {
    const base = createRecipeFromPreset('chromaticCurrent')
    for (let i = 0; i < 20; i++) {
      const next = randomizeRecipe(base, i + 5, { strength: 0.4, paletteChance: 1 })
      const [a] = next.layers
      const curated = CURATED_PALETTES.find((p) => p.id === a.params.paletteId)
      expect(curated).toBeDefined()
      expect(a.params.palette).toEqual(curated?.colors)
      expect(a.params.paletteId).not.toBe(base.layers[0].params.paletteId)
    }
  })

  it('can mutate multiple layers independently while keeping locks per layer', () => {
    const base = createRecipeFromPreset('nebulaBloom')
    const overlay = createLayerFromPreset('particleConstellation', { blendMode: 'screen', opacity: 0.6 })
    overlay.lockedParams = ['seed', 'size']
    base.layers.push(overlay)
    const next = randomizeRecipe(base, 424242, { strength: 0.6 })
    expect(next.layers).toHaveLength(2)
    expect(next.layers[0].seed).not.toBe(base.layers[0].seed)
    expect(next.layers[1].seed).toBe(overlay.seed)
    expect(next.layers[1].params.size).toBe(overlay.params.size)
    expect(next.layers[1].blendMode).toBe('screen')
    expect(next.layers[1].opacity).toBe(0.6)
  })

  it('generates four named, distinct local variations that respect locks', () => {
    const base = createRecipeFromPreset('kaleidoBloom')
    base.layers[0].lockedParams = ['symmetry', 'seed', 'paletteId']
    const variations = generateLocalVariations(base, 'variation-seed', 4)
    expect(variations).toHaveLength(4)
    expect(new Set(variations.map((v) => v.label)).size).toBe(4)
    const serialized = variations.map((v) => JSON.stringify(v.recipe.layers))
    expect(new Set(serialized).size).toBe(4)
    for (const v of variations) {
      expect(v.recipe.layers[0].params.symmetry).toBe(base.layers[0].params.symmetry)
      expect(v.recipe.layers[0].seed).toBe(base.layers[0].seed)
      expect(v.recipe.layers[0].params.paletteId).toBe(base.layers[0].params.paletteId)
      expect(() => sanitizeRecipe(v.recipe)).not.toThrow()
    }
    // Deterministic for the same seed.
    const again = generateLocalVariations(base, 'variation-seed', 4)
    expect(again.map((v) => v.recipe)).toEqual(variations.map((v) => v.recipe))
  })

  it('mutateLayer works standalone with an Rng and never mutates the input', () => {
    const layer = createLayerFromPreset('tidalInterference')
    const snapshot = JSON.stringify(layer)
    const mutated = mutateLayer(layer, new Rng(99), { strength: 0.7 })
    expect(JSON.stringify(layer)).toBe(snapshot)
    expect(mutated).not.toEqual(layer)
    expect(mutated.params.palette).not.toBe(layer.params.palette)
  })
})
