import { describe, expect, it } from 'vitest'
import { PRESETS, EFFECT_FAMILIES, getPresetShader } from '../src/effects/registry'
import { createLayerFromPreset, createRecipeFromPreset, createStarterProject, makeDefaultParams } from '../src/effects/factory'
import { CURATED_PALETTES, getPaletteColors } from '../src/effects/palettes'
import { STELLAR_FRAG, STELLAR_HAZE_FRAG, STELLAR_VERT } from '../src/effects/glsl/stellarMaelstrom'
import { SNOW_FRAG, SNOW_HAZE_FRAG, SNOW_VERT } from '../src/effects/glsl/snowfall'
import {
  ValidationError,
  parseProjectFile,
  projectFileText,
  sanitizeLayer,
  sanitizeProject,
  sanitizeRecipe,
} from '../src/schemas/recipe'
import { MAX_LAYERS, SCHEMA_VERSION, type EffectRecipe } from '../src/types'

describe('preset registry', () => {
  it('provides at least 8 presets across at least 4 effect families', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(8)
    const types = new Set(PRESETS.map((p) => p.type))
    expect(types.size).toBeGreaterThanOrEqual(4)
    expect(EFFECT_FAMILIES.map((f) => f.type).sort()).toEqual(Array.from(types).sort())
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length)
    expect(new Set(PRESETS.map((p) => p.category)).size).toBeGreaterThanOrEqual(5)
  })

  it('every preset defines palette parameters, unique keys and valid defaults', () => {
    for (const p of PRESETS) {
      const keys = p.params.map((d) => d.key)
      expect(new Set(keys).size, p.id).toBe(keys.length)
      expect(keys, p.id).toContain('paletteId')
      expect(keys, p.id).toContain('palette')
      for (const d of p.params) {
        if (d.type === 'number') {
          expect(typeof d.defaultValue, `${p.id}.${d.key}`).toBe('number')
          const v = d.defaultValue as number
          expect(v, `${p.id}.${d.key}`).toBeGreaterThanOrEqual(d.min as number)
          expect(v, `${p.id}.${d.key}`).toBeLessThanOrEqual(d.max as number)
          expect(d.step, `${p.id}.${d.key}`).toBeGreaterThan(0)
          if (d.variant) {
            expect(d.variant[0]).toBeGreaterThanOrEqual(d.min as number)
            expect(d.variant[1]).toBeLessThanOrEqual(d.max as number)
            expect(d.variant[0]).toBeLessThanOrEqual(d.variant[1])
          }
        }
        if (d.type === 'select') {
          const values = (d.options ?? []).map((o) => o.value)
          expect(values, `${p.id}.${d.key}`).toContain(String(d.defaultValue))
        }
      }
      const params = makeDefaultParams(p.id)
      expect(Array.isArray(params.palette)).toBe(true)
      expect(params.paletteId).toBe(p.defaultPaletteId)
      // Shader select params must be numeric so they can be bound as float uniforms.
      for (const d of p.params) {
        if (d.type === 'select' && d.key !== 'paletteId') {
          for (const o of d.options ?? []) expect(Number.isNaN(Number(o.value)), `${p.id}.${d.key}`).toBe(false)
        }
      }
    }
  })

  it('ships the showcase presets with curated palettes and shader sources', () => {
    const showcase = [
      'gargantua',
      'voltaicTempest',
      'prismCathedral',
      'hyperspace',
      'infiniteBloom',
      'fireworkFinale',
      'sunforge',
      'neonRain',
      'abyssalDrift',
      'clockworkCosmos',
      'aetherium',
      'infiniteDescent',
      'stormChaser',
      'murmuration',
    ]
    for (const id of showcase) {
      const preset = PRESETS.find((p) => p.id === id)
      expect(preset, id).toBeTruthy()
      expect(getPaletteColors(preset!.defaultPaletteId), id).toHaveLength(5)
      expect(getPresetShader(id), id).toContain('renderEffect')
      expect(getPresetShader(id).length, id).toBeGreaterThan(3000)
      expect(preset!.params.length, id).toBeGreaterThanOrEqual(7)
    }
    expect(PRESETS).toHaveLength(25)
    const categories = new Set(PRESETS.map((p) => p.category))
    for (const cat of ['Cosmic', 'Light', 'Fractal', 'Worlds']) expect(categories.has(cat as never), cat).toBe(true)
  })

  it('ships the Stellar Maelstrom 3D particle flythrough with its dedicated shaders', () => {
    const preset = PRESETS.find((p) => p.id === 'stellarMaelstrom')
    expect(preset).toBeTruthy()
    expect(preset!.type).toBe('particleField')
    expect(getPaletteColors(preset!.defaultPaletteId)).toEqual(['#03030F', '#23105E', '#7048FF', '#22E1FF', '#FFD37A'])
    expect(preset!.params.length).toBeGreaterThanOrEqual(8)
    // Every non-palette parameter must be consumed by the particle vertex shader and/or the haze shader.
    const shaderSource = `${STELLAR_VERT}\n${STELLAR_FRAG}\n${STELLAR_HAZE_FRAG}`
    for (const d of preset!.params) {
      if (d.key === 'palette' || d.key === 'paletteId') continue
      expect(shaderSource, d.key).toContain(`u_${d.key}`)
    }
    // The particle and haze shaders share the camera rig and periodic flight uniforms.
    for (const token of ['gPhase', 'gAudioBass', 'gAudioMid', 'gAudioHigh', 'gAudioBeat', 'gPointerDesign', 'gPulse']) {
      expect(STELLAR_VERT, token).toContain(token)
      expect(STELLAR_HAZE_FRAG, token).toContain(token)
    }
    expect(STELLAR_VERT.length).toBeGreaterThan(3000)
    expect(STELLAR_FRAG.length).toBeGreaterThan(1000)
    expect(STELLAR_HAZE_FRAG.length).toBeGreaterThan(3000)
    // Whole-cycle flight controls keep the loop seamless.
    for (const key of ['flight', 'speed', 'roll']) {
      const d = preset!.params.find((p) => p.key === key)!
      expect(d.type).toBe('select')
      for (const o of d.options ?? []) expect(Number.isInteger(Number(o.value)), `${key}=${o.value}`).toBe(true)
    }
    // Flythrough is the default camera; Simple swirl preserves the calmer orbiting view.
    const flight = preset!.params.find((p) => p.key === 'flight')!
    expect(flight.defaultValue).toBe('1')
    expect((flight.options ?? []).map((o) => o.value)).toEqual(['1', '0'])
    expect(makeDefaultParams('stellarMaelstrom').flight).toBe('1')
  })

  it('ships the Snowfall 3D particle storm with its dedicated shaders and palette', () => {
    const preset = PRESETS.find((p) => p.id === 'snowfall')
    expect(preset).toBeTruthy()
    expect(preset!.type).toBe('particleField')
    expect(getPaletteColors(preset!.defaultPaletteId)).toEqual(['#030A18', '#0D2440', '#27B7A9', '#9FE8FF', '#FFF4E0'])
    expect(preset!.params.length).toBeGreaterThanOrEqual(8)
    const shaderSource = `${SNOW_VERT}\n${SNOW_FRAG}\n${SNOW_HAZE_FRAG}`
    for (const d of preset!.params) {
      if (d.key === 'palette' || d.key === 'paletteId') continue
      expect(shaderSource, d.key).toContain(`u_${d.key}`)
    }
    // The particle and backdrop shaders share the gliding camera rig, audio and pulse state.
    for (const token of ['u_glide', 'gPhase', 'gAudioBass', 'gAudioMid', 'gAudioHigh', 'gAudioBeat', 'gPointerDesign', 'gPulse']) {
      expect(SNOW_VERT, token).toContain(token)
      expect(SNOW_HAZE_FRAG, token).toContain(token)
    }
    expect(SNOW_VERT.length).toBeGreaterThan(2500)
    expect(SNOW_FRAG.length).toBeGreaterThan(1500)
    expect(SNOW_HAZE_FRAG.length).toBeGreaterThan(3000)
    // Wind selects map to whole integer fall/stream cycles per loop so the loop closes seamlessly.
    const wind = preset!.params.find((p) => p.key === 'wind')!
    expect(wind.type).toBe('select')
    expect((wind.options ?? []).map((o) => o.value)).toEqual(['1', '2', '3', '4'])
    expect(makeDefaultParams('snowfall').wind).toBe('2')
  })

  it('builds canonical recipes from every preset', () => {
    for (const p of PRESETS) {
      const recipe = createRecipeFromPreset(p.id)
      expect(recipe.schemaVersion).toBe(SCHEMA_VERSION)
      expect(recipe.layers).toHaveLength(1)
      expect(recipe.layers[0].type).toBe(p.type)
      expect(recipe.layers[0].params.palette).toEqual(getPaletteColors(p.defaultPaletteId))
      expect(() => sanitizeRecipe(recipe)).not.toThrow()
      expect(recipe.animation.durationSeconds).toBe(p.durationSeconds)
    }
  })
})

describe('sanitizeLayer / sanitizeRecipe validation', () => {
  const base = () => createRecipeFromPreset('chromaticCurrent').layers[0]

  it('rejects unknown presets, mismatched effect types and unsupported blend modes', () => {
    expect(() => sanitizeLayer({ ...base(), presetId: 'notARealPreset' })).toThrow(ValidationError)
    expect(() => sanitizeLayer({ ...base(), type: 'particleField' })).toThrow(/does not match preset/)
    expect(() => sanitizeLayer({ ...base(), blendMode: 'overlay' })).toThrow(/unsupported blend mode/)
    expect(() => sanitizeLayer({ ...base(), seed: 'abc' })).toThrow(ValidationError)
  })

  it('rejects unknown parameter names with a helpful message', () => {
    expect(() => sanitizeLayer({ ...base(), params: { ...base().params, magicPixels: 12 } })).toThrow(/unknown parameter "magicPixels"/)
  })

  it('clamps numeric parameters into their allowed ranges', () => {
    const layer = sanitizeLayer({ ...base(), params: { ...base().params, ribbons: 999, thickness: -5, scale: 1.2345 } })
    expect(layer.params.ribbons).toBe(12)
    expect(layer.params.thickness).toBe(0.05)
    expect(layer.params.scale).toBeCloseTo(1.2345, 5)
  })

  it('resolves curated and custom palettes consistently', () => {
    const withCurated = sanitizeLayer({ ...base(), params: { paletteId: 'glacier-silk' } })
    expect(withCurated.params.paletteId).toBe('glacier-silk')
    expect(withCurated.params.palette).toEqual(getPaletteColors('glacier-silk'))

    const customStops = ['#000011', '#2233AA', '#66CCFF', '#FFFFFF']
    const withCustom = sanitizeLayer({ ...base(), params: { paletteId: 'custom', palette: customStops } })
    expect(withCustom.params.paletteId).toBe('custom')
    expect(withCustom.params.palette).toEqual(customStops)

    // Curated id with mismatching stops becomes a custom palette rather than lying about its id.
    const mismatched = sanitizeLayer({ ...base(), params: { paletteId: 'violet-tide', palette: customStops } })
    expect(mismatched.params.paletteId).toBe('custom')
    expect(mismatched.params.palette).toEqual(customStops)

    expect(() => sanitizeLayer({ ...base(), params: { paletteId: 'nope' } })).toThrow(/unknown palette/)
    expect(() => sanitizeLayer({ ...base(), params: { palette: ['#fff'] } })).toThrow(/valid hex colour|2–5/)
    expect(() => sanitizeLayer({ ...base(), params: { palette: ['#111111'] } })).toThrow(/2–5/)
  })

  it('keeps only known lock keys and de-duplicates layer ids in a recipe', () => {
    const l = sanitizeLayer({ ...base(), id: 'same', lockedParams: ['scale', 'seed', 'bogus'] })
    expect(l.lockedParams.sort()).toEqual(['scale', 'seed'])
    const recipe = createRecipeFromPreset('chromaticCurrent')
    const copy = createLayerFromPreset('liquidSilk', { id: recipe.layers[0].id })
    recipe.layers.push(copy)
    const clean = sanitizeRecipe(recipe)
    expect(new Set(clean.layers.map((x) => x.id)).size).toBe(2)
  })

  it('validates recipe structure, types and numeric ranges', () => {
    const r = createRecipeFromPreset('tidalInterference')
    expect(() => sanitizeRecipe({ ...r, layers: [] })).toThrow(/at least one layer/)
    expect(() => sanitizeRecipe({ ...r, layers: new Array(MAX_LAYERS + 1).fill(r.layers[0]) })).toThrow(/maximum/)
    expect(() => sanitizeRecipe({ ...r, schemaVersion: 99 })).toThrow(/newer/)
    const wild = sanitizeRecipe({
      ...r,
      title: '   ',
      canvas: { aspectRatio: 'bogus', backgroundColor: 'nope' },
      animation: { playing: 'yes', speed: 999, durationSeconds: -3, normalizedTime: 4.25, loop: false },
      render: { bloom: 99, contrast: -5, intensity: 'x', backgroundColor: '#112233' },
    })
    expect(wild.title).toBe('Untitled Composition')
    expect(wild.canvas).toEqual({ aspectRatio: 'viewport', backgroundColor: '#05060D' })
    expect(wild.animation.playing).toBe(true)
    expect(wild.animation.speed).toBe(8)
    expect(wild.animation.durationSeconds).toBe(2)
    expect(wild.animation.normalizedTime).toBeCloseTo(0.25, 6)
    expect(wild.animation.loop).toBe(false)
    expect(wild.render.bloom).toBe(1.2)
    expect(wild.render.contrast).toBe(0.5)
    expect(wild.render.backgroundColor).toBe('#112233')
    expect(wild.render.vignette).toBeGreaterThanOrEqual(0)
  })
})

describe('project import / export / migration', () => {
  it('round-trips an exported project through validation', () => {
    const project = createStarterProject()
    const parsed = parseProjectFile(projectFileText(project))
    expect(parsed.id).toBe(project.id)
    expect(parsed.name).toBe(project.name)
    expect(parsed.recipe.layers).toEqual(project.recipe.layers)
    expect(parsed.recipe.render).toEqual(project.recipe.render)
    expect(parsed.schemaVersion).toBe(SCHEMA_VERSION)
  })

  it('migrates legacy v0 documents without schemaVersion, render or snapshots', () => {
    const recipe = createRecipeFromPreset('auroraVeil') as Partial<EffectRecipe>
    delete recipe.render
    delete recipe.canvas
    delete recipe.schemaVersion
    delete recipe.title
    delete recipe.basePresetId
    const legacy = {
      id: 'legacy-project',
      name: 'Old Aurora',
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-02T00:00:00.000Z',
      recipe: { layers: recipe.layers, animation: { normalizedTime: 0.5 } },
    }
    const migrated = sanitizeProject(legacy)
    expect(migrated.schemaVersion).toBe(1)
    expect(migrated.snapshots).toEqual([])
    expect(migrated.recipe.title).toBe('Aurora Veil')
    expect(migrated.recipe.canvas.aspectRatio).toBe('viewport')
    expect(migrated.recipe.render.bloom).toBeGreaterThan(0)
    expect(migrated.recipe.animation.normalizedTime).toBe(0.5)
  })

  it('rejects malformed JSON, newer schemas, and unsupported presets with clear errors', () => {
    expect(() => parseProjectFile('{not json')).toThrow(/not valid JSON/)
    expect(() => parseProjectFile(JSON.stringify({ project: { schemaVersion: 7, recipe: {} } }))).toThrow(/newer/)
    const project = createStarterProject()
    const broken = structuredClone(project) as unknown as { recipe: { layers: { presetId: string }[] } }
    broken.recipe.layers[0].presetId = 'imaginaryEffect'
    expect(() => sanitizeProject(broken)).toThrow(/unsupported preset/)
  })

  it('skips corrupt snapshots instead of discarding the whole project', () => {
    const project = createStarterProject()
    const raw = {
      ...structuredClone(project),
      snapshots: [
        { id: 'bad', name: 'Broken', recipe: { layers: [] } },
        { id: 'good', name: 'Good', createdAt: new Date().toISOString(), recipe: structuredClone(project.recipe) },
      ],
    }
    const clean = sanitizeProject(raw)
    expect(clean.snapshots.map((s) => s.id)).toEqual(['good'])
  })

  it('accepts raw project objects as well as wrapped exports', () => {
    const project = createStarterProject()
    const raw = parseProjectFile(JSON.stringify(project))
    expect(raw.id).toBe(project.id)
  })
})

describe('curated palettes', () => {
  it('are ordered dark to bright and contain five valid hex stops', () => {
    expect(CURATED_PALETTES.length).toBeGreaterThanOrEqual(10)
    for (const p of CURATED_PALETTES) {
      expect(p.colors).toHaveLength(5)
      for (const c of p.colors) expect(c).toMatch(/^#[0-9A-F]{6}$/i)
      const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) * 0.3 + parseInt(hex.slice(3, 5), 16) * 0.59 + parseInt(hex.slice(5, 7), 16) * 0.11
      expect(lum(p.colors[0])).toBeLessThan(lum(p.colors[p.colors.length - 1]))
    }
  })
})
