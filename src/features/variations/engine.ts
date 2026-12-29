import type { EffectLayer, EffectRecipe, ParamValue } from '../../types'
import { CURATED_PALETTES } from '../../effects/palettes'
import { requirePreset } from '../../effects/registry'
import { Rng, clamp, randomSeedInt, roundToStep } from '../../utils/rng'

export interface MutationOptions {
  /** 0..1 — how far values may travel from their current position. */
  strength: number
  /** Probability that an unlocked palette is swapped for another curated palette. */
  paletteChance: number
  /** If true, palette picks must differ from the current palette. */
  forcePaletteChange?: boolean
  /** If false, keep the layer seed fixed (locks still apply). */
  changeSeed?: boolean
}

const DEFAULT_OPTIONS: MutationOptions = { strength: 0.5, paletteChance: 0.45 }

function mutateNumber(value: number, desc: NonNullable<ReturnType<typeof requirePreset>['params'][number]>, rng: Rng, strength: number): number {
  const min = desc.min ?? 0
  const max = desc.max ?? 1
  const [vmin, vmax] = desc.variant ?? [min, max]
  const step = desc.variantStep ?? desc.step ?? 0.01
  let next: number
  if (rng.next() < 0.28) {
    // Exploration jump within the constrained, aesthetically safe range.
    next = rng.range(vmin, vmax)
  } else {
    const centre = clamp(value, vmin, vmax)
    const sigma = (vmax - vmin) * 0.24 * Math.max(0.1, strength) + step * 0.5
    next = centre + rng.gaussian() * sigma
  }
  next = roundToStep(next, step)
  return clamp(next, min, max)
}

/** Mutate one layer in place-safe fashion (returns a new layer). Respects lockedParams. */
export function mutateLayer(layer: EffectLayer, rng: Rng, options: Partial<MutationOptions> = {}): EffectLayer {
  const opts = { ...DEFAULT_OPTIONS, ...options }
  const preset = requirePreset(layer.presetId)
  const locked = new Set(layer.lockedParams)
  const next: EffectLayer = {
    ...layer,
    params: { ...layer.params, palette: Array.isArray(layer.params.palette) ? [...layer.params.palette] : layer.params.palette },
    lockedParams: [...layer.lockedParams],
  }

  if (opts.changeSeed !== false && !locked.has('seed')) {
    next.seed = randomSeedInt(rng)
  }

  for (const desc of preset.params) {
    if (desc.key === 'paletteId' || desc.key === 'palette') continue
    if (locked.has(desc.key)) continue
    const current = next.params[desc.key]
    switch (desc.type) {
      case 'number':
      case 'seed': {
        const cur = typeof current === 'number' ? current : Number(desc.defaultValue)
        next.params[desc.key] = mutateNumber(cur, desc, rng, opts.strength)
        break
      }
      case 'boolean': {
        if (rng.chance(0.22 + 0.2 * opts.strength)) {
          next.params[desc.key] = !(current === true)
        }
        break
      }
      case 'select': {
        const choices = desc.options ?? []
        if (choices.length > 1 && rng.chance(0.18 + 0.22 * opts.strength)) {
          const others = choices.filter((o) => o.value !== String(current))
          next.params[desc.key] = rng.pick(others).value
        }
        break
      }
      default:
        break
    }
  }

  const paletteLocked = locked.has('paletteId') || locked.has('palette')
  if (!paletteLocked) {
    const currentId = String(next.params.paletteId ?? '')
    const shouldChange = opts.forcePaletteChange || rng.chance(opts.paletteChance)
    if (shouldChange) {
      const candidates = CURATED_PALETTES.filter((p) => p.id !== currentId)
      if (candidates.length > 0) {
        const chosen = rng.pick(candidates)
        next.params.paletteId = chosen.id
        next.params.palette = [...chosen.colors]
      }
    }
  }
  return next
}

export interface RandomizeRecipeOptions extends Partial<MutationOptions> {
  /** Keep the recipe title untouched (default true). */
  preserveTitle?: boolean
}

/** Create a constrained variation of a whole recipe using a deterministic seed. */
export function randomizeRecipe(recipe: EffectRecipe, seed: number | string, options: RandomizeRecipeOptions = {}): EffectRecipe {
  const rng = new Rng(seed)
  const { preserveTitle = true, ...mutation } = options
  const next = structuredClone(recipe)
  next.layers = next.layers.map((layer) => mutateLayer(layer, rng, mutation))
  if (!preserveTitle) next.title = recipe.title
  return next
}

export interface VariationSuggestion {
  id: string
  label: string
  hint: string
  recipe: EffectRecipe
}

interface VariationStrategy {
  label: string
  hint: string
  options: Partial<MutationOptions>
}

export const VARIATION_STRATEGIES: VariationStrategy[] = [
  { label: 'Subtle drift', hint: 'Small nudges to unlocked controls', options: { strength: 0.28, paletteChance: 0.08 } },
  {
    label: 'Colour shift',
    hint: 'New curated palette, moderate changes',
    options: { strength: 0.42, paletteChance: 0.96, forcePaletteChange: true },
  },
  { label: 'Bold remix', hint: 'Wider excursions across unlocked controls', options: { strength: 0.95, paletteChance: 0.55 } },
  { label: 'Fresh seed', hint: 'Same recipe, brand new seed', options: { strength: 0.14, paletteChance: 0.12 } },
]

/** Locally generate four deterministic, aesthetically bounded variations. */
export function generateLocalVariations(recipe: EffectRecipe, seed: number | string, count = 4): VariationSuggestion[] {
  const base = new Rng(seed)
  const out: VariationSuggestion[] = []
  for (let i = 0; i < count; i++) {
    const strategy = VARIATION_STRATEGIES[i % VARIATION_STRATEGIES.length]
    const variantRecipe = randomizeRecipe(recipe, Math.floor(base.next() * 2 ** 31), strategy.options)
    out.push({
      id: `var_${i}_${Math.floor(base.next() * 1e9)}`,
      label: strategy.label,
      hint: strategy.hint,
      recipe: variantRecipe,
    })
  }
  return out
}

/** Format a param value for compact display. */
export function formatParamValue(value: ParamValue, step?: number): string {
  if (typeof value === 'number') {
    const decimals = step && step < 1 ? Math.min(3, Math.max(0, Math.ceil(-Math.log10(step)))) : 0
    return value.toFixed(decimals)
  }
  if (typeof value === 'boolean') return value ? 'On' : 'Off'
  if (Array.isArray(value)) return value.join(', ')
  return value
}
