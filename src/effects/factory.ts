import {
  DEFAULT_ANIMATION,
  DEFAULT_RENDER_SETTINGS,
  MAX_SEED,
  SCHEMA_VERSION,
  type AnimationSettings,
  type ArtProject,
  type EffectLayer,
  type EffectRecipe,
  type ParamValue,
  type RenderSettings,
} from '../types'
import { createId } from '../utils/id'
import { getPaletteColors } from './palettes'
import { DEFAULT_PRESET_ID, requirePreset } from './registry'

export function makeDefaultParams(presetId: string): Record<string, ParamValue> {
  const preset = requirePreset(presetId)
  const params: Record<string, ParamValue> = {}
  for (const d of preset.params) {
    params[d.key] = Array.isArray(d.defaultValue) ? [...d.defaultValue] : d.defaultValue
  }
  return params
}

export function clampSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 0
  return Math.max(0, Math.min(MAX_SEED, Math.round(seed)))
}

export interface LayerOverrides {
  id?: string
  name?: string
  seed?: number
  enabled?: boolean
  opacity?: number
  blendMode?: EffectLayer['blendMode']
  params?: Record<string, ParamValue>
  lockedParams?: string[]
}

export function createLayerFromPreset(presetId: string, overrides: LayerOverrides = {}): EffectLayer {
  const preset = requirePreset(presetId)
  const params = makeDefaultParams(presetId)
  if (overrides.params) {
    for (const [k, v] of Object.entries(overrides.params)) {
      if (k in params) params[k] = Array.isArray(v) ? [...v] : v
    }
  }
  return {
    id: overrides.id ?? createId('layer'),
    type: preset.type,
    presetId,
    name: overrides.name ?? preset.name,
    enabled: overrides.enabled ?? true,
    opacity: overrides.opacity ?? 1,
    blendMode: overrides.blendMode ?? 'normal',
    seed: clampSeed(overrides.seed ?? preset.defaultSeed),
    params,
    lockedParams: overrides.lockedParams ?? [],
  }
}

export interface RecipeOptions {
  title?: string
  description?: string
  seed?: number
  normalizedTime?: number
  playing?: boolean
  render?: Partial<RenderSettings>
  animation?: Partial<AnimationSettings>
  paletteId?: string
}

export function createRecipeFromPreset(presetId: string = DEFAULT_PRESET_ID, opts: RecipeOptions = {}): EffectRecipe {
  const preset = requirePreset(presetId)
  let layer = createLayerFromPreset(presetId, { seed: opts.seed })
  if (opts.paletteId) {
    layer = {
      ...layer,
      params: {
        ...layer.params,
        paletteId: opts.paletteId,
        palette: getPaletteColors(opts.paletteId),
      },
    }
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    title: opts.title ?? preset.name,
    description: opts.description ?? preset.description,
    basePresetId: preset.id,
    canvas: { aspectRatio: 'viewport', backgroundColor: DEFAULT_RENDER_SETTINGS.backgroundColor },
    render: { ...DEFAULT_RENDER_SETTINGS, ...opts.render },
    layers: [layer],
    animation: {
      ...DEFAULT_ANIMATION,
      durationSeconds: preset.durationSeconds,
      normalizedTime: opts.normalizedTime ?? 0,
      playing: opts.playing ?? true,
      ...opts.animation,
    },
  }
}

export function createStarterProject(name = 'Chromatic Current — Studio Debut'): ArtProject {
  const now = new Date().toISOString()
  return {
    schemaVersion: SCHEMA_VERSION,
    id: createId('proj'),
    name,
    createdAt: now,
    updatedAt: now,
    basePresetId: DEFAULT_PRESET_ID,
    recipe: createRecipeFromPreset(DEFAULT_PRESET_ID, {
      normalizedTime: 0.08,
      playing: true,
    }),
    snapshots: [],
  }
}

/** A second curated starter direction, used by "New project" when a blank-ish start is requested. */
export function createBlankProject(name = 'Untitled Composition'): ArtProject {
  const now = new Date().toISOString()
  return {
    schemaVersion: SCHEMA_VERSION,
    id: createId('proj'),
    name,
    createdAt: now,
    updatedAt: now,
    basePresetId: DEFAULT_PRESET_ID,
    recipe: createRecipeFromPreset(DEFAULT_PRESET_ID, {
      title: 'Untitled Composition',
      seed: 20481,
      normalizedTime: 0,
      playing: true,
    }),
    snapshots: [],
  }
}

export function cloneRecipe(recipe: EffectRecipe): EffectRecipe {
  return structuredClone(recipe)
}

export function newSeedValue(): number {
  return Math.floor(Math.random() * 990000) + 10000
}
