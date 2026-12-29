import {
  DEFAULT_RENDER_SETTINGS,
  MAX_SEED,
  type EffectLayer,
  type EffectRecipe,
  type ParamValue,
} from '../../types'
import { makeDefaultParams } from '../../effects/factory'
import { getPaletteColors, matchPaletteId, normalizeHexColor } from '../../effects/palettes'
import { getPreset } from '../../effects/registry'
import { ValidationError, sanitizeRecipe } from '../../schemas/recipe'
import { clamp } from '../../utils/rng'
import type { AiCreateEnvelope, AiModifyEnvelope, NormalizedAiLayer } from './types'

function rawLayerFromAi(layer: NormalizedAiLayer) {
  return {
    type: layer.type,
    presetId: layer.presetId,
    name: layer.name,
    enabled: layer.enabled ?? true,
    opacity: layer.opacity ?? 1,
    blendMode: layer.blendMode ?? 'normal',
    seed: layer.seed,
    params: layer.params,
    lockedParams: [],
  }
}

/** Build and validate a complete recipe from an AI "create" envelope. */
export function buildRecipeFromAiCreate(envelope: AiCreateEnvelope, current: EffectRecipe): EffectRecipe {
  if (!envelope || !Array.isArray(envelope.layers) || envelope.layers.length === 0) {
    throw new ValidationError('The AI response did not contain any layers.')
  }
  const firstPreset = getPreset(envelope.layers[0].presetId)
  if (!firstPreset) throw new ValidationError(`The AI proposed an unknown preset "${envelope.layers[0].presetId}".`)
  const raw = {
    schemaVersion: 1,
    title: envelope.title || 'AI Composition',
    description: envelope.description || undefined,
    basePresetId: firstPreset.id,
    // Keep the user's current framing; look is reset to our tuned defaults.
    canvas: { aspectRatio: current.canvas.aspectRatio, backgroundColor: DEFAULT_RENDER_SETTINGS.backgroundColor },
    render: { ...DEFAULT_RENDER_SETTINGS },
    layers: envelope.layers.map(rawLayerFromAi),
    animation: {
      ...current.animation,
      durationSeconds: firstPreset.durationSeconds,
    },
  }
  return sanitizeRecipe(raw)
}

/** Build the four AI variation recipes. */
export function buildRecipesFromAiVariations(recipes: AiCreateEnvelope[], current: EffectRecipe): EffectRecipe[] {
  if (!Array.isArray(recipes) || recipes.length === 0) throw new ValidationError('The AI response did not contain any variations.')
  return recipes.map((env) => buildRecipeFromAiCreate(env, current))
}

/**
 * Apply a targeted AI modification to a single layer only. Locked parameters are
 * re-asserted client-side (defence in depth on top of the bridge's stripping).
 */
export function applyAiModification(current: EffectRecipe, layerId: string, patch: AiModifyEnvelope['patch']): EffectRecipe {
  const draft = structuredClone(current)
  const layer = draft.layers.find((l) => l.id === layerId)
  if (!layer) throw new ValidationError('The layer targeted by the AI no longer exists.')
  const locked = new Set(layer.lockedParams)
  const oldSeed = layer.seed
  const oldParams: Record<string, ParamValue> = { ...layer.params }

  if (patch.presetId && patch.presetId !== layer.presetId) {
    const newPreset = getPreset(patch.presetId)
    if (!newPreset) throw new ValidationError(`The AI proposed an unknown preset "${patch.presetId}".`)
    if (newPreset.type !== layer.type) throw new ValidationError('An AI edit cannot change a layer to a different effect family.')
    layer.presetId = newPreset.id
    layer.type = newPreset.type
    layer.params = makeDefaultParams(newPreset.id)
    // Keep the existing palette if the layer keeps its preset family unless the patch says otherwise.
    if (!patch.params || (!('paletteId' in patch.params) && !('palette' in patch.params))) {
      if (Array.isArray(oldParams.palette)) layer.params.palette = [...(oldParams.palette as string[])]
      if (typeof oldParams.paletteId === 'string') layer.params.paletteId = oldParams.paletteId
    }
    const validKeys = new Set(['seed', ...newPreset.params.map((p) => p.key)])
    layer.lockedParams = layer.lockedParams.filter((k) => validKeys.has(k))
  }

  const params = patch.params ?? {}
  const preset = getPreset(layer.presetId)
  if (!preset) throw new ValidationError('Unknown preset after AI edit.')
  const validKeys = new Set(preset.params.map((p) => p.key))
  for (const [key, value] of Object.entries(params)) {
    if (!validKeys.has(key)) continue
    if (key === 'paletteId' || key === 'palette') {
      if (locked.has('paletteId') || locked.has('palette')) continue
      if (key === 'paletteId') {
        const id = String(value)
        layer.params.paletteId = id
        if (id !== 'custom') layer.params.palette = getPaletteColors(id)
      } else if (Array.isArray(value)) {
        const stops = value.map((c) => normalizeHexColor(String(c))).slice(0, 5)
        if (stops.length >= 2) {
          layer.params.palette = stops
          layer.params.paletteId = matchPaletteId(stops)
        }
      }
    } else if (!locked.has(key)) {
      layer.params[key] = Array.isArray(value) ? [...value] : (value as ParamValue)
    }
  }

  // Re-assert locked values from the original layer.
  for (const key of layer.lockedParams) {
    if (key === 'seed') {
      layer.seed = oldSeed
      continue
    }
    const targets = key === 'palette' || key === 'paletteId' ? ['paletteId', 'palette'] : [key]
    for (const tk of targets) {
      if (validKeys.has(tk) && tk in oldParams) {
        const old = oldParams[tk]
        layer.params[tk] = Array.isArray(old) ? [...old] : old
      }
    }
  }

  if (typeof patch.seed === 'number' && !locked.has('seed')) layer.seed = clamp(Math.round(patch.seed), 0, MAX_SEED)
  if (typeof patch.opacity === 'number') layer.opacity = clamp(patch.opacity, 0, 1)
  if (patch.blendMode === 'normal' || patch.blendMode === 'add' || patch.blendMode === 'screen' || patch.blendMode === 'multiply') {
    layer.blendMode = patch.blendMode
  }
  if (typeof patch.name === 'string' && patch.name.trim()) layer.name = patch.name.trim().slice(0, 80)
  if (typeof patch.title === 'string' && patch.title.trim()) draft.title = patch.title.trim().slice(0, 80)
  if (typeof patch.description === 'string' && patch.description.trim()) draft.description = patch.description.trim().slice(0, 400)

  return sanitizeRecipe(draft)
}

/** Summarise the parameter differences between two layers (for the AI draft preview). */
export function describeLayerChanges(before: EffectLayer | undefined, after: EffectLayer): string[] {
  const changes: string[] = []
  if (!before) return changes
  if (before.presetId !== after.presetId) changes.push(`Preset: ${before.presetId} → ${after.presetId}`)
  if (before.seed !== after.seed) changes.push(`Seed: ${before.seed} → ${after.seed}`)
  if (Math.abs(before.opacity - after.opacity) > 1e-4) changes.push(`Opacity: ${before.opacity.toFixed(2)} → ${after.opacity.toFixed(2)}`)
  if (before.blendMode !== after.blendMode) changes.push(`Blend: ${before.blendMode} → ${after.blendMode}`)
  const keys = new Set([...Object.keys(before.params), ...Object.keys(after.params)])
  for (const key of keys) {
    if (key === 'palette') continue
    const a = before.params[key]
    const b = after.params[key]
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      const fmt = (v: ParamValue | undefined) =>
        typeof v === 'number' ? (Math.abs(v) < 1 ? v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '') : v.toFixed(1)) : String(v)
      changes.push(`${key}: ${fmt(a)} → ${fmt(b)}`)
    } else if (key === 'paletteId') {
      // unchanged id
    }
  }
  if (JSON.stringify(before.params.palette) !== JSON.stringify(after.params.palette) && !changes.some((c) => c.startsWith('paletteId'))) {
    changes.push('palette: custom stops updated')
  }
  return changes
}
