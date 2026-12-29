// Structural validation for AI-generated recipes. The browser performs its own
// full semantic validation before applying anything; this server-side pass keeps
// malformed or out-of-catalog model output from ever reaching the client.

export type CatalogParamType = 'number' | 'boolean' | 'color' | 'select' | 'palette' | 'seed'

export interface CatalogParam {
  key: string
  label?: string
  type: CatalogParamType
  min?: number
  max?: number
  step?: number
  options?: { label: string; value: string }[]
  defaultValue?: unknown
}

export interface CatalogPreset {
  id: string
  type: string
  name: string
  description?: string
  defaultPaletteId?: string
  durationSeconds?: number
  interactive?: boolean
  params: CatalogParam[]
}

export interface CatalogPalette {
  id: string
  name: string
  colors: string[]
}

export interface Catalog {
  presets: CatalogPreset[]
  palettes: CatalogPalette[]
  blendModes?: string[]
  maxLayers?: number
}

export interface NormalizedLayer {
  type: string
  presetId: string
  name?: string
  enabled?: boolean
  opacity?: number
  blendMode?: string
  seed?: number
  params: Record<string, unknown>
}

const HEX_RE = /^#?[0-9a-fA-F]{6}$/
const DEFAULT_BLENDS = ['normal', 'add', 'screen', 'multiply']

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function clampNum(n: number, min?: number, max?: number): number {
  let v = n
  if (typeof min === 'number' && v < min) v = min
  if (typeof max === 'number' && v > max) v = max
  return v
}

export function validateCatalog(catalog: unknown): Catalog | null {
  if (!isRecord(catalog)) return null
  if (!Array.isArray(catalog.presets) || !Array.isArray(catalog.palettes)) return null
  for (const p of catalog.presets) {
    if (!isRecord(p) || typeof p.id !== 'string' || typeof p.type !== 'string' || !Array.isArray(p.params)) return null
  }
  for (const p of catalog.palettes) {
    if (!isRecord(p) || typeof p.id !== 'string' || !Array.isArray(p.colors)) return null
  }
  return catalog as unknown as Catalog
}

export function validateLayerCandidate(
  raw: unknown,
  catalog: Catalog,
  index: number,
): { ok: true; value: NormalizedLayer } | { ok: false; error: string } {
  const label = `layers[${index}]`
  if (!isRecord(raw)) return { ok: false, error: `${label} must be an object` }
  const presetId = typeof raw.presetId === 'string' ? raw.presetId : typeof raw.preset === 'string' ? raw.preset : ''
  const preset = catalog.presets.find((p) => p.id === presetId)
  if (!preset) {
    return {
      ok: false,
      error: `${label}: unknown presetId "${presetId}". Allowed presets: ${catalog.presets.map((p) => p.id).join(', ')}`,
    }
  }
  if (typeof raw.type !== 'string' || raw.type !== preset.type) {
    return { ok: false, error: `${label}: type must be "${preset.type}" for preset "${preset.id}"` }
  }
  const blends = catalog.blendModes && catalog.blendModes.length ? catalog.blendModes : DEFAULT_BLENDS
  let blendMode: string | undefined
  if (raw.blendMode !== undefined) {
    if (typeof raw.blendMode !== 'string' || !blends.includes(raw.blendMode)) {
      return { ok: false, error: `${label}: blendMode must be one of ${blends.join(', ')}` }
    }
    blendMode = raw.blendMode
  }
  let opacity: number | undefined
  if (raw.opacity !== undefined) {
    if (typeof raw.opacity !== 'number' || !Number.isFinite(raw.opacity)) {
      return { ok: false, error: `${label}: opacity must be a number between 0 and 1` }
    }
    opacity = clampNum(raw.opacity, 0, 1)
  }
  let seed: number | undefined
  if (raw.seed !== undefined) {
    if (typeof raw.seed !== 'number' || !Number.isFinite(raw.seed)) {
      return { ok: false, error: `${label}: seed must be an integer between 0 and 999999` }
    }
    seed = Math.round(clampNum(raw.seed, 0, 999999))
  }
  if (raw.name !== undefined && typeof raw.name !== 'string') {
    return { ok: false, error: `${label}: name must be a string` }
  }
  if (raw.enabled !== undefined && typeof raw.enabled !== 'boolean') {
    return { ok: false, error: `${label}: enabled must be true or false` }
  }

  const paramsOut: Record<string, unknown> = {}
  if (raw.params !== undefined) {
    if (!isRecord(raw.params)) return { ok: false, error: `${label}: params must be an object` }
    for (const [key, value] of Object.entries(raw.params)) {
      const desc = preset.params.find((p) => p.key === key)
      if (!desc) {
        return {
          ok: false,
          error: `${label}: unknown parameter "${key}" for preset "${preset.id}". Allowed: ${preset.params.map((p) => p.key).join(', ')}`,
        }
      }
      if (value === null || value === undefined) continue
      if (desc.type === 'number' || desc.type === 'seed') {
        const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
        if (!Number.isFinite(n)) return { ok: false, error: `${label}.params.${key} must be a number` }
        paramsOut[key] = clampNum(n, desc.min, desc.max)
      } else if (desc.type === 'boolean') {
        if (typeof value !== 'boolean') return { ok: false, error: `${label}.params.${key} must be true or false` }
        paramsOut[key] = value
      } else if (desc.type === 'select') {
        const s = typeof value === 'number' ? String(value) : value
        if (key === 'paletteId') {
          if (typeof s !== 'string' || (s !== 'custom' && !catalog.palettes.some((p) => p.id === s))) {
            return {
              ok: false,
              error: `${label}.params.paletteId must be one of ${catalog.palettes.map((p) => p.id).join(', ')} or "custom"`,
            }
          }
          paramsOut[key] = s
        } else {
          const allowed = (desc.options ?? []).map((o) => String(o.value))
          if (typeof s !== 'string' || !allowed.includes(s)) {
            return { ok: false, error: `${label}.params.${key} must be one of ${allowed.join(', ')}` }
          }
          paramsOut[key] = s
        }
      } else if (desc.type === 'palette') {
        if (!Array.isArray(value) || value.length < 2 || value.length > 5 || !value.every((c) => typeof c === 'string' && HEX_RE.test(c))) {
          return { ok: false, error: `${label}.params.${key} must be an array of 2–5 hex colours like "#1B1670"` }
        }
        paramsOut[key] = value.map((c) => (String(c).startsWith('#') ? String(c).toUpperCase() : `#${String(c).toUpperCase()}`))
      } else if (desc.type === 'color') {
        if (typeof value !== 'string' || !HEX_RE.test(value)) {
          return { ok: false, error: `${label}.params.${key} must be a hex colour like "#1B1670"` }
        }
        paramsOut[key] = value.startsWith('#') ? value.toUpperCase() : `#${value.toUpperCase()}`
      } else {
        return { ok: false, error: `${label}.params.${key} has unsupported type` }
      }
    }
  }

  return {
    ok: true,
    value: {
      type: preset.type,
      presetId: preset.id,
      name: typeof raw.name === 'string' ? raw.name.slice(0, 80) : undefined,
      enabled: raw.enabled as boolean | undefined,
      opacity,
      blendMode,
      seed,
      params: paramsOut,
    },
  }
}

export function validateCreateEnvelope(
  raw: unknown,
  catalog: Catalog,
): { ok: true; value: { title: string; description: string; layers: NormalizedLayer[]; note?: string } } | { ok: false; error: string } {
  if (!isRecord(raw)) return { ok: false, error: 'Response must be a single JSON object' }
  const maxLayers = catalog.maxLayers ?? 8
  if (!Array.isArray(raw.layers)) return { ok: false, error: 'Missing "layers" array' }
  if (raw.layers.length < 1 || raw.layers.length > maxLayers) {
    return { ok: false, error: `"layers" must contain between 1 and ${maxLayers} layers` }
  }
  const layers: NormalizedLayer[] = []
  for (let i = 0; i < raw.layers.length; i++) {
    const res = validateLayerCandidate(raw.layers[i], catalog, i)
    if (!res.ok) return res
    layers.push(res.value)
  }
  if (raw.title !== undefined && typeof raw.title !== 'string') return { ok: false, error: '"title" must be a string' }
  if (raw.description !== undefined && typeof raw.description !== 'string') {
    return { ok: false, error: '"description" must be a string' }
  }
  return {
    ok: true,
    value: {
      title: typeof raw.title === 'string' ? raw.title.slice(0, 80) : 'AI Composition',
      description: typeof raw.description === 'string' ? raw.description.slice(0, 400) : '',
      layers,
      note: typeof raw.note === 'string' ? raw.note.slice(0, 400) : undefined,
    },
  }
}

export function validateVariationEnvelope(
  raw: unknown,
  catalog: Catalog,
): { ok: true; value: { recipes: { title: string; description: string; layers: NormalizedLayer[]; note?: string }[] } } | { ok: false; error: string } {
  if (!isRecord(raw)) return { ok: false, error: 'Response must be a single JSON object' }
  const arr = Array.isArray(raw.recipes) ? raw.recipes : Array.isArray(raw.variations) ? raw.variations : null
  if (!arr) return { ok: false, error: 'Missing "recipes" array' }
  if (!Array.isArray(arr) || arr.length !== 4) return { ok: false, error: '"recipes" must contain exactly 4 recipe objects' }
  const recipes: { title: string; description: string; layers: NormalizedLayer[]; note?: string }[] = []
  for (let i = 0; i < arr.length; i++) {
    const res = validateCreateEnvelope(arr[i], catalog)
    if (!res.ok) return { ok: false, error: `recipes[${i}]: ${res.error}` }
    recipes.push(res.value)
  }
  return { ok: true, value: { recipes } }
}

export interface ModifyContextRecipe {
  title?: string
  layers: { id: string; type: string; presetId: string; params: Record<string, unknown>; lockedParams?: string[]; seed?: number }[]
}

export function validateModifyEnvelope(
  raw: unknown,
  catalog: Catalog,
  contextRecipe: ModifyContextRecipe | undefined,
): { ok: true; value: { title?: string; description?: string; layerId: string; patch: Record<string, unknown>; note?: string } } | { ok: false; error: string } {
  if (!isRecord(raw)) return { ok: false, error: 'Response must be a single JSON object' }
  const layerId = typeof raw.layerId === 'string' ? raw.layerId : ''
  if (!contextRecipe || !Array.isArray(contextRecipe.layers)) return { ok: false, error: 'Modify requests require a context recipe' }
  const target = contextRecipe.layers.find((l) => l.id === layerId)
  if (!target) {
    return {
      ok: false,
      error: `"layerId" must be one of the existing layers: ${contextRecipe.layers.map((l) => l.id).join(', ')}`,
    }
  }
  if (!isRecord(raw.patch)) return { ok: false, error: 'Missing "patch" object' }
  const patchRaw = raw.patch
  const outPatch: Record<string, unknown> = {}
  const presetIdRaw = patchRaw.presetId ?? patchRaw.preset
  let targetPreset = catalog.presets.find((p) => p.id === target.presetId)
  if (presetIdRaw !== undefined) {
    if (typeof presetIdRaw !== 'string') return { ok: false, error: 'patch.presetId must be a string' }
    const np = catalog.presets.find((p) => p.id === presetIdRaw)
    if (!np) return { ok: false, error: `patch.presetId "${presetIdRaw}" is not an approved preset` }
    // Changing preset must stay within the same rendering family (no replacing the whole composition).
    if (!targetPreset || np.type !== targetPreset.type) {
      return { ok: false, error: `patch.presetId must keep the layer's effect type (${targetPreset?.type ?? 'unknown'})` }
    }
    targetPreset = np
    outPatch.presetId = np.id
  }
  if (!targetPreset) return { ok: false, error: 'Unknown target preset' }
  const locked = new Set(target.lockedParams ?? [])
  if (patchRaw.params !== undefined) {
    if (!isRecord(patchRaw.params)) return { ok: false, error: 'patch.params must be an object' }
    const paramsOut: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(patchRaw.params)) {
      const desc = targetPreset.params.find((p) => p.key === key)
      if (!desc) {
        return {
          ok: false,
          error: `patch.params.${key} is not a parameter of "${targetPreset.id}". Allowed: ${targetPreset.params.map((p) => p.key).join(', ')}`,
        }
      }
      // Locked parameters are preserved: silently ignore any attempted change by the model.
      if (locked.has(key)) continue
      const res = validateLayerCandidate(
        { type: targetPreset.type, presetId: targetPreset.id, params: { [key]: value } },
        catalog,
        -1,
      )
      if (!res.ok) return { ok: false, error: `patch.${res.error.replace(/^layers\[-1\]\.?/, '')}` }
      paramsOut[key] = res.value.params[key]
    }
    outPatch.params = paramsOut
  }
  if (patchRaw.seed !== undefined && !locked.has('seed')) {
    if (typeof patchRaw.seed !== 'number' || !Number.isFinite(patchRaw.seed)) return { ok: false, error: 'patch.seed must be a number' }
    outPatch.seed = Math.round(clampNum(patchRaw.seed, 0, 999999))
  }
  if (patchRaw.opacity !== undefined) {
    if (typeof patchRaw.opacity !== 'number' || !Number.isFinite(patchRaw.opacity)) return { ok: false, error: 'patch.opacity must be a number' }
    outPatch.opacity = clampNum(patchRaw.opacity, 0, 1)
  }
  if (patchRaw.blendMode !== undefined) {
    const blends = catalog.blendModes && catalog.blendModes.length ? catalog.blendModes : DEFAULT_BLENDS
    if (typeof patchRaw.blendMode !== 'string' || !blends.includes(patchRaw.blendMode)) {
      return { ok: false, error: `patch.blendMode must be one of ${blends.join(', ')}` }
    }
    outPatch.blendMode = patchRaw.blendMode
  }
  if (patchRaw.name !== undefined) {
    if (typeof patchRaw.name !== 'string') return { ok: false, error: 'patch.name must be a string' }
    outPatch.name = patchRaw.name.slice(0, 80)
  }
  if (raw.title !== undefined && typeof raw.title !== 'string') return { ok: false, error: '"title" must be a string' }
  if (raw.description !== undefined && typeof raw.description !== 'string') return { ok: false, error: '"description" must be a string' }
  return {
    ok: true,
    value: {
      title: typeof raw.title === 'string' ? raw.title.slice(0, 80) : undefined,
      description: typeof raw.description === 'string' ? raw.description.slice(0, 400) : undefined,
      layerId: target.id,
      patch: outPatch,
      note: typeof raw.note === 'string' ? raw.note.slice(0, 400) : undefined,
    },
  }
}

/** Extract the first JSON object from a model reply (tolerates code fences / preamble). */
export function extractJsonObject(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const trimmed = text.trim()
  if (!trimmed) return { ok: false, error: 'The model returned an empty response' }
  const candidates: string[] = []
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed)
  if (fence) candidates.push(fence[1].trim())
  candidates.push(trimmed)
  const first = trimmed.indexOf('{')
  const last = trimmed.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(trimmed.slice(first, last + 1))
  for (const c of candidates) {
    try {
      return { ok: true, value: JSON.parse(c) }
    } catch {
      // try next candidate
    }
  }
  return { ok: false, error: 'The model response did not contain a valid JSON object' }
}
