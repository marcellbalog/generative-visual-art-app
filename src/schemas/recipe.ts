import { z } from 'zod'
import {
  ASPECT_RATIOS,
  BLEND_MODES,
  DEFAULT_RENDER_SETTINGS,
  MAX_LAYERS,
  MAX_SEED,
  SCHEMA_VERSION,
  type AnimationSettings,
  type ArtProject,
  type ArtSnapshot,
  type AspectRatio,
  type BlendMode,
  type CanvasSettings,
  type EffectLayer,
  type EffectRecipe,
  type ParamValue,
  type RenderSettings,
} from '../types'
import { clamp } from '../utils/rng'
import { createId } from '../utils/id'
import { makeDefaultParams } from '../effects/factory'
import {
  CURATED_PALETTES,
  getPaletteById,
  getPaletteColors,
  isValidHexColor,
  matchPaletteId,
  normalizeHexColor,
} from '../effects/palettes'
import { getPreset, PRESETS } from '../effects/registry'
import { RENDER_RANGES } from '../effects/renderControls'

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((i) => `${i.path.length ? i.path.join('.') : 'value'}: ${i.message}`)
    .join('; ')
}

export const rawLayerSchema = z.object({
  id: z.string().optional(),
  type: z.string(),
  presetId: z.string(),
  name: z.string().optional(),
  enabled: z.boolean().optional(),
  opacity: z.number().optional(),
  blendMode: z.string().optional(),
  seed: z.number().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
  lockedParams: z.array(z.string()).optional(),
})

export type RawLayer = z.infer<typeof rawLayerSchema>

export const rawRecipeSchema = z.object({
  schemaVersion: z.number().optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  basePresetId: z.string().optional(),
  canvas: z
    .object({
      aspectRatio: z.string().optional(),
      backgroundColor: z.string().optional(),
    })
    .optional(),
  render: z.record(z.string(), z.unknown()).optional(),
  layers: z.array(z.unknown()),
  animation: z.record(z.string(), z.unknown()).optional(),
})

export const rawProjectSchema = z.object({
  schemaVersion: z.number().optional(),
  id: z.string().optional(),
  name: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  basePresetId: z.string().optional(),
  recipe: z.unknown(),
  snapshots: z.array(z.unknown()).optional(),
})

function sanitizeNumberParam(raw: unknown, desc: { min?: number; max?: number; step?: number; key: string }, path: string): number {
  let value: number
  if (typeof raw === 'number') value = raw
  else if (typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))) value = Number(raw)
  else throw new ValidationError(`${path}: expected a number`)
  if (!Number.isFinite(value)) throw new ValidationError(`${path}: expected a finite number`)
  const min = desc.min ?? -Infinity
  const max = desc.max ?? Infinity
  // Clamp only — precise numeric entry is preserved (sliders still use the descriptor step).
  return clamp(value, min, max)
}

function sanitizePaletteStops(raw: unknown, path: string): string[] {
  if (!Array.isArray(raw)) throw new ValidationError(`${path}: expected an array of 2–5 hex colours`)
  if (raw.length < 2 || raw.length > 5) throw new ValidationError(`${path}: palette must contain 2–5 colours`)
  return raw.map((c, i) => {
    if (typeof c !== 'string' || !isValidHexColor(c)) {
      throw new ValidationError(`${path}[${i}]: "${String(c)}" is not a valid hex colour`)
    }
    return normalizeHexColor(c)
  })
}

/**
 * Validate and canonicalise a single layer (from imported projects or AI drafts).
 * Unknown presets, mismatched effect types, blend modes and parameter names are rejected.
 */
export function sanitizeLayer(raw: unknown, index = 0): EffectLayer {
  const label = `Layer ${index + 1}`
  const parsed = rawLayerSchema.safeParse(raw)
  if (!parsed.success) throw new ValidationError(`${label}: ${formatZodIssues(parsed.error)}`)
  const l = parsed.data

  const preset = getPreset(l.presetId)
  if (!preset) {
    throw new ValidationError(
      `${label}: unsupported preset "${l.presetId}". Supported presets: ${PRESETS.map((p) => p.id).join(', ')}`,
    )
  }
  if (l.type !== preset.type) {
    throw new ValidationError(`${label}: effect type "${l.type}" does not match preset "${preset.id}" (${preset.type})`)
  }
  if (l.blendMode !== undefined && !BLEND_MODES.includes(l.blendMode as BlendMode)) {
    throw new ValidationError(`${label}: unsupported blend mode "${l.blendMode}". Use one of ${BLEND_MODES.join(', ')}`)
  }
  if (l.name !== undefined && typeof l.name !== 'string') {
    throw new ValidationError(`${label}: name must be a string`)
  }

  const rawParams = l.params ?? {}
  const params: Record<string, ParamValue> = makeDefaultParams(preset.id)
  let rawPalette: unknown = undefined
  let rawPaletteId: unknown = undefined
  let hasPalette = false
  let hasPaletteId = false

  for (const [key, value] of Object.entries(rawParams)) {
    const desc = preset.params.find((p) => p.key === key)
    if (!desc) {
      const allowed = preset.params.map((p) => p.key).join(', ')
      throw new ValidationError(`${label}: unknown parameter "${key}" for preset "${preset.id}". Allowed: ${allowed}`)
    }
    if (value === undefined || value === null) continue
    if (key === 'palette') {
      rawPalette = value
      hasPalette = true
      continue
    }
    if (key === 'paletteId') {
      rawPaletteId = value
      hasPaletteId = true
      continue
    }
    const path = `${label}.${key}`
    switch (desc.type) {
      case 'number':
      case 'seed':
        params[key] = sanitizeNumberParam(value, desc, path)
        break
      case 'boolean':
        if (typeof value !== 'boolean') throw new ValidationError(`${path}: expected true or false`)
        params[key] = value
        break
      case 'select': {
        const str = typeof value === 'number' ? String(value) : value
        const opt = desc.options?.find((o) => o.value === String(str))
        if (!opt) {
          throw new ValidationError(
            `${path}: "${String(value)}" is not a valid option. Allowed: ${desc.options?.map((o) => o.value).join(', ')}`,
          )
        }
        params[key] = opt.value
        break
      }
      case 'color':
        if (typeof value !== 'string' || !isValidHexColor(value)) {
          throw new ValidationError(`${path}: "${String(value)}" is not a valid hex colour`)
        }
        params[key] = normalizeHexColor(value)
        break
      case 'palette':
        params[key] = sanitizePaletteStops(value, path)
        break
    }
  }

  // Palette id + stops are linked: resolve them together for consistency.
  let paletteStops: string[] | null = null
  if (hasPalette) paletteStops = sanitizePaletteStops(rawPalette, `${label}.palette`)

  if (hasPaletteId) {
    const pid = String(rawPaletteId)
    const curated = getPaletteById(pid)
    if (curated) {
      if (!paletteStops) paletteStops = [...curated.colors]
      // If the explicit stops differ from the curated palette, the layer is custom.
      const same = paletteStops.map((c) => c.toUpperCase()).join(',') === curated.colors.map((c) => c.toUpperCase()).join(',')
      params.paletteId = same ? curated.id : matchPaletteId(paletteStops)
      params.palette = paletteStops
    } else if (pid === 'custom') {
      if (!paletteStops) {
        const keep = params.palette
        if (Array.isArray(keep) && keep.length >= 2) paletteStops = [...keep]
        else paletteStops = getPaletteColors(preset.defaultPaletteId)
      }
      params.paletteId = 'custom'
      params.palette = paletteStops
    } else {
      throw new ValidationError(
        `${label}.paletteId: unknown palette "${pid}". Allowed: ${['custom', ...CURATED_PALETTES.map((p) => p.id)].join(', ')}`,
      )
    }
  } else if (paletteStops) {
    params.palette = paletteStops
    params.paletteId = matchPaletteId(paletteStops)
  } else {
    params.paletteId = preset.defaultPaletteId
    params.palette = getPaletteColors(preset.defaultPaletteId)
  }

  const knownLockKeys = new Set<string>(['seed', ...preset.params.map((p) => p.key)])
  const lockedParams = Array.from(new Set((l.lockedParams ?? []).filter((k) => knownLockKeys.has(k))))

  return {
    id: l.id && l.id.trim() ? l.id : createId('layer'),
    type: preset.type,
    presetId: preset.id,
    name: (l.name ?? preset.name).slice(0, 80),
    enabled: l.enabled ?? true,
    opacity: l.opacity === undefined ? 1 : clamp(l.opacity, 0, 1),
    blendMode: (l.blendMode as BlendMode | undefined) ?? 'normal',
    seed: l.seed === undefined ? preset.defaultSeed : clamp(Math.round(l.seed), 0, MAX_SEED),
    params,
    lockedParams,
  }
}

export function sanitizeRender(raw: unknown): RenderSettings {
  const out: RenderSettings = { ...DEFAULT_RENDER_SETTINGS }
  if (!raw || typeof raw !== 'object') return out
  const rec = raw as Record<string, unknown>
  for (const [key, value] of Object.entries(rec)) {
    if (key === 'backgroundColor') {
      if (typeof value === 'string' && isValidHexColor(value)) out.backgroundColor = normalizeHexColor(value)
      continue
    }
    const range = RENDER_RANGES[key]
    if (!range) continue
    const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
    if (Number.isFinite(n)) {
      ;(out as unknown as Record<string, number>)[key] = clamp(n, range[0], range[1])
    }
  }
  return out
}

export function sanitizeCanvas(raw: unknown): CanvasSettings {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const aspectRatio = ASPECT_RATIOS.includes(rec.aspectRatio as AspectRatio) ? (rec.aspectRatio as AspectRatio) : 'viewport'
  const backgroundColor =
    typeof rec.backgroundColor === 'string' && isValidHexColor(rec.backgroundColor)
      ? normalizeHexColor(rec.backgroundColor)
      : DEFAULT_RENDER_SETTINGS.backgroundColor
  return { aspectRatio, backgroundColor }
}

export function sanitizeAnimation(raw: unknown): AnimationSettings {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const playing = typeof rec.playing === 'boolean' ? rec.playing : true
  const speed = typeof rec.speed === 'number' && Number.isFinite(rec.speed) ? clamp(rec.speed, 0.05, 8) : 1
  const durationSeconds =
    typeof rec.durationSeconds === 'number' && Number.isFinite(rec.durationSeconds) ? clamp(rec.durationSeconds, 2, 120) : 12
  let normalizedTime =
    typeof rec.normalizedTime === 'number' && Number.isFinite(rec.normalizedTime) ? rec.normalizedTime % 1 : 0
  if (normalizedTime < 0) normalizedTime += 1
  if (!Number.isFinite(normalizedTime)) normalizedTime = 0
  const loop = typeof rec.loop === 'boolean' ? rec.loop : true
  return { playing, speed, durationSeconds, normalizedTime, loop }
}

/** Validate + canonicalise a recipe. Throws ValidationError with a human-readable message. */
export function sanitizeRecipe(raw: unknown): EffectRecipe {
  const parsed = rawRecipeSchema.safeParse(raw)
  if (!parsed.success) throw new ValidationError(formatZodIssues(parsed.error))
  const r = parsed.data
  if (r.schemaVersion !== undefined && r.schemaVersion > SCHEMA_VERSION) {
    throw new ValidationError(`Recipe schema version ${r.schemaVersion} is newer than this app supports (v${SCHEMA_VERSION}).`)
  }
  if (!Array.isArray(r.layers) || r.layers.length === 0) {
    throw new ValidationError('Recipe must contain at least one layer.')
  }
  if (r.layers.length > MAX_LAYERS) {
    throw new ValidationError(`Recipe has ${r.layers.length} layers; the maximum is ${MAX_LAYERS}.`)
  }
  const layers = r.layers.map((l, i) => sanitizeLayer(l, i))
  // Guarantee unique layer ids.
  const seen = new Set<string>()
  for (const layer of layers) {
    while (seen.has(layer.id)) layer.id = createId('layer')
    seen.add(layer.id)
  }
  const basePreset = r.basePresetId && getPreset(r.basePresetId) ? r.basePresetId : layers[0].presetId
  const title = (r.title ?? 'Untitled Composition').trim().slice(0, 80) || 'Untitled Composition'
  const description = typeof r.description === 'string' ? r.description.slice(0, 400) : undefined
  return {
    schemaVersion: SCHEMA_VERSION,
    title,
    description,
    basePresetId: basePreset,
    canvas: sanitizeCanvas(r.canvas),
    render: sanitizeRender(r.render),
    layers,
    animation: sanitizeAnimation(r.animation),
  }
}

export function sanitizeSnapshot(raw: unknown, index = 0): ArtSnapshot {
  if (!raw || typeof raw !== 'object') throw new ValidationError(`Snapshot ${index + 1} is not an object.`)
  const rec = raw as Record<string, unknown>
  const recipe = sanitizeRecipe(rec.recipe)
  const thumbnail =
    typeof rec.thumbnail === 'string' && rec.thumbnail.startsWith('data:image/') && rec.thumbnail.length < 2_000_000
      ? rec.thumbnail
      : undefined
  return {
    id: typeof rec.id === 'string' && rec.id ? rec.id : createId('snap'),
    name: typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim().slice(0, 80) : `Snapshot ${index + 1}`,
    createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString(),
    recipe,
    thumbnail,
  }
}

/**
 * Migrate older/looser project documents to the current shape before validation.
 * v0 (pre-schema) documents lacked schemaVersion, snapshots, render settings and canvas.
 */
export function migrateProject(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw
  const rec = raw as Record<string, unknown>
  // Unwrap exported container format.
  if (rec.project && typeof rec.project === 'object' && !rec.recipe) {
    return migrateProject(rec.project)
  }
  const version = typeof rec.schemaVersion === 'number' ? rec.schemaVersion : 0
  if (version > SCHEMA_VERSION) {
    throw new ValidationError(`Project schema version ${version} is newer than this app supports (v${SCHEMA_VERSION}).`)
  }
  const out: Record<string, unknown> = { ...rec }
  if (version < 1) {
    // v0 → v1: add defaults for fields that did not exist yet.
    out.basePresetId = out.basePresetId ?? undefined
    out.snapshots = Array.isArray(out.snapshots) ? out.snapshots : []
    out.schemaVersion = SCHEMA_VERSION
    if (out.recipe && typeof out.recipe === 'object') {
      const recipe = { ...(out.recipe as Record<string, unknown>) }
      if (!recipe.canvas) recipe.canvas = { aspectRatio: 'viewport' }
      if (!recipe.render) recipe.render = {}
      if (typeof recipe.title !== 'string' && typeof recipe.layers === 'object') {
        const first = Array.isArray(recipe.layers) ? (recipe.layers[0] as Record<string, unknown> | undefined) : undefined
        const pid = first && typeof first.presetId === 'string' ? first.presetId : undefined
        const preset = pid ? getPreset(pid) : undefined
        recipe.title = preset?.name ?? 'Untitled Composition'
      }
      out.recipe = recipe
    }
  }
  return out
}

export function sanitizeProject(raw: unknown): ArtProject {
  const migrated = migrateProject(raw)
  const parsed = rawProjectSchema.safeParse(migrated)
  if (!parsed.success) throw new ValidationError(`Project file is invalid: ${formatZodIssues(parsed.error)}`)
  const p = parsed.data
  const recipe = sanitizeRecipe(p.recipe)
  const snapshots: ArtSnapshot[] = []
  for (let i = 0; i < (p.snapshots ?? []).length; i++) {
    try {
      snapshots.push(sanitizeSnapshot(p.snapshots![i], i))
    } catch (err) {
      // Skip invalid snapshots but keep the project; caller may surface a warning separately.
      if (!(err instanceof ValidationError)) throw err
    }
  }
  const now = new Date().toISOString()
  const name = (p.name ?? 'Imported Project').trim().slice(0, 80) || 'Imported Project'
  return {
    schemaVersion: SCHEMA_VERSION,
    id: p.id && p.id.trim() ? p.id : createId('proj'),
    name,
    createdAt: typeof p.createdAt === 'string' ? p.createdAt : now,
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : now,
    basePresetId: getPreset(recipe.basePresetId ?? '') ? (recipe.basePresetId as string) : recipe.layers[0].presetId,
    recipe,
    snapshots,
  }
}

/** Parse project JSON text exported from lumadisplay (or a raw project object). */
export function parseProjectFile(text: string): ArtProject {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ValidationError('The file is not valid JSON.')
  }
  if (data && typeof data === 'object' && 'project' in (data as Record<string, unknown>)) {
    const wrapper = data as Record<string, unknown>
    // Accept both our export wrapper and a bare project object.
    return sanitizeProject(wrapper.project)
  }
  return sanitizeProject(data)
}

export function projectFileText(project: ArtProject): string {
  return JSON.stringify(
    {
      format: 'lumadisplay.project',
      exportVersion: 1,
      exportedAt: new Date().toISOString(),
      app: 'lumadisplay',
      project,
    },
    null,
    2,
  )
}
