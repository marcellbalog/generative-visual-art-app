// Development-only mock creative assistant.
// Enabled explicitly with LUMADISPLAY_AI_MODE=mock. The UI labels it clearly as a
// mock provider; it never pretends to be a real model. Used by tests and for
// exploring the AI preview/apply workflow without an OpenCode server.

import type { Catalog, CatalogParam, CatalogPreset, ModifyContextRecipe, NormalizedLayer } from '../schemas.js'

function hashPrompt(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function pick<T>(arr: T[], n: number): T {
  return arr[((n % arr.length) + arr.length) % arr.length]
}

function clamp(v: number, min?: number, max?: number): number {
  let out = v
  if (typeof min === 'number' && out < min) out = min
  if (typeof max === 'number' && out > max) out = max
  return out
}

function roundStep(v: number, step?: number): number {
  if (!step || step <= 0) return v
  return Math.round(v / step) * step
}

const PRESET_KEYWORDS: [RegExp, string][] = [
  [/particle|dust|firefl|constellation|mote|spark|comet|starfield/i, 'particleConstellation'],
  [/cell|organic|bio|tissue|coral|membrane|microscop|alive|grow/i, 'organicCells'],
  [/topo|contour|terrain|cartograph|elevation|map/i, 'topographicReverie'],
  [/kaleido|mandala|flower|symmetr|rosette|geometric/i, 'kaleidoBloom'],
  [/interference|caustic|ripple|wave|tide|ocean|water|pool/i, 'tidalInterference'],
  [/nebula|galaxy|cosmic|space|supernova|cloud/i, 'nebulaBloom'],
  [/silk|liquid|glossy|metallic|molten|satin|chrome/i, 'liquidSilk'],
  [/ribbon|current|stream|flow|plasma|electric|wind/i, 'chromaticCurrent'],
  [/aurora|curtain|northern lights|mountain/i, 'auroraVeil'],
]

function choosePreset(prompt: string, catalog: Catalog): CatalogPreset {
  for (const [re, id] of PRESET_KEYWORDS) {
    if (re.test(prompt)) {
      const found = catalog.presets.find((p) => p.id === id)
      if (found) return found
    }
  }
  return catalog.presets.find((p) => p.id === 'chromaticCurrent') ?? catalog.presets[0]
}

function choosePalette(prompt: string, preset: CatalogPreset, catalog: Catalog, offset = 0): string {
  const byId = (id: string) => (catalog.palettes.some((p) => p.id === id) ? id : null)
  const rules: [RegExp, string[]][] = [
    [/teal|cyan|turquoise|aqua|ice|glacier/i, ['caustic-ice', 'glacier-silk', 'aurora-jade']],
    [/violet|purple|indigo|lavender|iris/i, ['violet-tide', 'electric-dawn']],
    [/pink|rose|magenta|blush/i, ['rose-quartz', 'nebula-rose', 'theatre-plum']],
    [/green|emerald|jade|forest|mint/i, ['aurora-jade', 'caustic-ice']],
    [/gold|amber|warm|sunset|honey/i, ['solar-silk', 'midnight-gold', 'ember-tide']],
    [/ember|fire|lava|flame|orange/i, ['ember-tide', 'solar-silk']],
    [/mono|black and white|monochrome|greyscale|grayscale|ink/i, ['mono-ink']],
    [/plum|coral|theatre|dusk/i, ['theatre-plum', 'rose-quartz']],
    [/neon|electric|vivid|cyber/i, ['electric-dawn', 'violet-tide']],
    [/midnight|navy|gold/i, ['midnight-gold', 'glacier-silk']],
    [/rose|nebula/i, ['nebula-rose', 'rose-quartz']],
  ]
  for (const [re, ids] of rules) {
    if (re.test(prompt)) {
      const id = byId(ids[offset % ids.length])
      if (id) return id
    }
  }
  const fallback = [preset.defaultPaletteId ?? 'violet-tide', 'glacier-silk', 'theatre-plum', 'midnight-gold', 'electric-dawn']
  for (let i = 0; i < fallback.length; i++) {
    const id = byId(fallback[(offset + i) % fallback.length])
    if (id) return id
  }
  return catalog.palettes[0].id
}

function tweakNumber(desc: CatalogParam, base: number, n: number, strength = 0.16): number {
  const min = desc.min ?? 0
  const max = desc.max ?? 1
  const span = max - min
  const delta = ((n % 7) - 3) / 3 * span * strength
  const stepped = roundStep(clamp(base + delta, min, max), desc.step)
  return clamp(stepped, min, max)
}

function buildLayerParams(
  preset: CatalogPreset,
  prompt: string,
  paletteId: string,
  seedNum: number,
  tweaks: boolean,
): Record<string, unknown> {
  const params: Record<string, unknown> = { paletteId }
  let counter = 0
  for (const desc of preset.params) {
    if (desc.key === 'paletteId' || desc.key === 'palette') continue
    counter++
    const n = (seedNum >> (counter * 2)) ^ (seedNum + counter * 37)
    if (desc.type === 'number' || desc.type === 'seed') {
      const base = typeof desc.defaultValue === 'number' ? desc.defaultValue : Number(desc.defaultValue) || 0
      params[desc.key] = tweaks ? tweakNumber(desc, base, n, 0.12) : base
    } else if (desc.type === 'boolean') {
      params[desc.key] = desc.defaultValue === true
    } else if (desc.type === 'select') {
      params[desc.key] = typeof desc.defaultValue === 'string' ? desc.defaultValue : (desc.options?.[0]?.value ?? '0')
    }
  }
  // Prompt-driven parameter nudges (kept subtle and within catalog ranges).
  const slow = /slow|calm|gentl|quiet|delicat|peaceful|still/i.test(prompt)
  for (const key of ['flow', 'wobble', 'swirl']) {
    const desc = preset.params.find((p) => p.key === key)
    if (desc && typeof params[key] === 'number') {
      params[key] = clamp(roundStep(clamp((params[key] as number) * (slow ? 0.62 : 1.08), desc.min, desc.max), desc.step), desc.min, desc.max)
    }
  }
  if (/bright|luminous|glow|radiant|vivid/i.test(prompt)) {
    for (const key of ['glow', 'twinkle', 'haze', 'chroma']) {
      const desc = preset.params.find((p) => p.key === key)
      if (desc && typeof params[key] === 'number') {
        params[key] = clamp(roundStep(clamp((params[key] as number) * 1.22, desc.min, desc.max), desc.step), desc.min, desc.max)
      }
    }
  }
  if (/dark|moody|quiet dark|noir|shadow/i.test(prompt)) {
    for (const key of ['glow', 'haze', 'twinkle', 'stars']) {
      const desc = preset.params.find((p) => p.key === key)
      if (desc && typeof params[key] === 'number') {
        params[key] = clamp(roundStep(clamp((params[key] as number) * 0.78, desc.min, desc.max), desc.step), desc.min, desc.max)
      }
    }
  }
  return params
}

export function mockCreateRecipe(prompt: string, catalog: Catalog, variant = 0): unknown {
  const h = hashPrompt(prompt) + variant * 7919
  const preset = choosePreset(prompt, catalog)
  const paletteId = choosePalette(prompt, preset, catalog, variant)
  const layer: NormalizedLayer = {
    type: preset.type,
    presetId: preset.id,
    name: preset.name,
    enabled: true,
    opacity: 1,
    blendMode: 'normal',
    seed: 10000 + (h % 900000),
    params: buildLayerParams(preset, prompt, paletteId, h, true),
  }
  const layers: NormalizedLayer[] = [layer]
  // Add a subtle particle overlay when the request hints at layered stars.
  if (/star|particle|dust|twinkl|layer|combined/i.test(prompt) && prompt.length > 24) {
    const particle = catalog.presets.find((p) => p.id === 'particleConstellation')
    if (particle && particle.id !== preset.id) {
      layers.push({
        type: particle.type,
        presetId: particle.id,
        name: 'Star dust overlay',
        enabled: true,
        opacity: 0.55,
        blendMode: 'screen',
        seed: 10000 + ((h * 3) % 900000),
        params: buildLayerParams(particle, prompt, choosePalette('electric neon', particle, catalog, variant), h ^ 0x5bd1e995, true),
      })
    }
  }
  return {
    title: mockTitle(preset, prompt),
    description: `A simulated mock-provider variation built on ${preset.name}.`,
    layers,
  }
}

function mockTitle(preset: CatalogPreset, prompt: string): string {
  const words = prompt
    .replace(/[^a-zA-Z ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 4)
    .slice(0, 2)
  if (words.length === 2) {
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
    return `${cap(words[0])} ${cap(words[1])}`
  }
  return `${preset.name} Study`
}

export function mockModifyRecipe(prompt: string, catalog: Catalog, recipe: ModifyContextRecipe | undefined, selectedLayerId: string | undefined): unknown {
  const layers = recipe?.layers ?? []
  const target = layers.find((l) => l.id === selectedLayerId) ?? layers[0]
  if (!target) {
    return { layerId: '', patch: {}, note: 'No layer available to modify.' }
  }
  const preset = catalog.presets.find((p) => p.id === target.presetId)
  const locked = new Set(target.lockedParams ?? [])
  const patchParams: Record<string, unknown> = {}
  const h = hashPrompt(prompt)
  if (preset) {
    const slow = /slow|calm|gentl|quiet|delicat|subtle/i.test(prompt)
    const sd = /slow|calm|gentl|quiet|delicat/i.test(prompt)
    let changed = 0
    for (const desc of preset.params) {
      if (desc.key === 'paletteId' || desc.key === 'palette' || locked.has(desc.key)) continue
      if (desc.type !== 'number') continue
      const cur = typeof target.params[desc.key] === 'number' ? (target.params[desc.key] as number) : undefined
      if (cur === undefined) continue
      const influential = /flow|scale|distortion|glow|swirl|density|ribbons|sharpness|trail|curtain|petals|depth|frequency/i
      if (influential.test(desc.key) && changed < 2) {
        const factor = sd ? 0.72 : 1.0 + (((h >> (changed * 3)) & 3) + 1) * 0.07
        patchParams[desc.key] = clamp(roundStep(clamp(cur * factor, desc.min, desc.max), desc.step), desc.min, desc.max)
        changed++
      }
    }
    if (!/keep (the )?palette|same palette|keep colou?r/i.test(prompt) && !locked.has('paletteId')) {
      const wantPalette = choosePalette(prompt, preset, catalog, 1)
      if (/colou?r|palette|tone|hue|warm|cool|teal|violet|rose|gold|green|amber/i.test(prompt) || h % 3 === 0) {
        patchParams.paletteId = wantPalette
      }
    }
  }
  const patch: Record<string, unknown> = { params: patchParams }
  if (!locked.has('seed')) patch.seed = 10000 + ((h * 13 + 7) % 900000)
  return {
    layerId: target.id,
    patch,
    note: `Mock adjustment: retuned ${Object.keys(patchParams).filter((k) => k !== 'paletteId').join(', ') || 'the layer'} while keeping locked controls fixed.`,
  }
}

export function mockVariations(prompt: string, catalog: Catalog, recipe: ModifyContextRecipe | undefined): unknown {
  const baseLayers = recipe?.layers ?? []
  const recipes: unknown[] = []
  const h = hashPrompt(prompt)
  for (let v = 0; v < 4; v++) {
    const layers: NormalizedLayer[] = baseLayers.map((layer, li) => {
      const preset = catalog.presets.find((p) => p.id === layer.presetId)
      const locked = new Set(layer.lockedParams ?? [])
      const basePalette = typeof layer.params.paletteId === 'string' ? layer.params.paletteId : (preset?.defaultPaletteId ?? catalog.palettes[0].id)
      const paletteIndex = catalog.palettes.findIndex((p) => p.id === basePalette)
      const nextPalette = catalog.palettes[(paletteIndex + v + 1 + li) % catalog.palettes.length].id
      const params: Record<string, unknown> = {}
      if (preset) {
        for (const desc of preset.params) {
          if (desc.key === 'paletteId' || desc.key === 'palette') continue
          const cur = layer.params[desc.key]
          if (locked.has(desc.key)) {
            params[desc.key] = cur
            continue
          }
          if (desc.type === 'number' || desc.type === 'seed') {
            const base = typeof cur === 'number' ? cur : typeof desc.defaultValue === 'number' ? desc.defaultValue : 0
            params[desc.key] = tweakNumber(desc, base, h + v * 131 + li * 17 + desc.key.length, 0.22)
          } else {
            params[desc.key] = cur ?? desc.defaultValue
          }
        }
      } else {
        Object.assign(params, layer.params)
      }
      if (!locked.has('paletteId') && !locked.has('palette')) params.paletteId = nextPalette
      else if (typeof layer.params.paletteId === 'string') params.paletteId = layer.params.paletteId
      return {
        type: layer.type,
        presetId: layer.presetId,
        name: layer.presetId === 'particleConstellation' && v % 2 === 1 ? 'Particle Constellation' : undefined,
        enabled: true,
        opacity: 1,
        blendMode: 'normal',
        seed: locked.has('seed') && typeof (layer as { seed?: number }).seed === 'number' ? (layer as { seed?: number }).seed : 10000 + ((h * (v + 3) + li * 53) % 900000),
        params,
      }
    })
    const paletteName = catalog.palettes[(v + 1) % catalog.palettes.length]?.name ?? 'Palette'
    recipes.push({
      title: `${recipe?.title ?? 'Composition'} — Variation ${v + 1}`,
      description: `Mock variation ${v + 1} exploring a ${paletteName.toLowerCase()} palette and shifted seeds.`,
      layers,
    })
  }
  return { recipes }
}

export function mockExplain(mode: 'explain' | 'directions', prompt: string, recipe: ModifyContextRecipe | undefined): string {
  const layers = recipe?.layers ?? []
  if (mode === 'directions') {
    const lines = [
      'Mock creative directions (simulated — connect OpenCode for real model suggestions):',
      `1. Push depth: pair "${layers[0]?.presetId ?? 'chromaticCurrent'}" with a low-opacity Particle Constellation overlay in Screen mode for parallax atmosphere.`,
      '2. Shape the light: lower bloom intensity slightly while raising Bloom threshold so only the brightest filaments glow.',
      '3. Slow the rhythm: halve the animation speed and reduce Flow strength for a calmer, more cinematic drift.',
    ]
    return lines.join('\n')
  }
  const names = layers.map((l) => `"${l.presetId}"`).join(', ')
  const glowNotes = layers
    .map((l) => {
      const g = l.params.glow ?? l.params.bloom ?? l.params.twinkle
      return `${l.presetId} (glow ${typeof g === 'number' ? g.toFixed(2) : 'default'})`
    })
    .join('; ')
  return [
    `This composition uses ${layers.length} layer${layers.length === 1 ? '' : 's'}: ${names}.`,
    `Highlights come from the bright palette stops at the top of each layer's ramp, amplified by the restrained bloom pass; current settings: ${glowNotes}.`,
    'Motion is driven by the shared loop phase: animated noise, rotating folds or orbiting particles evolve periodically so the artwork loops cleanly.',
    `To explore, try adjusting Scale, Distortion or the palette on the selected layer — or reduce Bloom to see how much of the glow is post-processing versus the shader itself. (Simulated mock explanation${prompt ? ` for: "${prompt.slice(0, 80)}"` : ''}.)`,
  ].join(' ')
}
