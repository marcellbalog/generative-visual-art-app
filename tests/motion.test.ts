import { describe, expect, it } from 'vitest'
import { DEFAULT_RENDER_SETTINGS, type AudioReactionStyle } from '../src/types'
import { RENDER_CONTROLS } from '../src/effects/renderControls'
import { createRecipeFromPreset } from '../src/effects/factory'
import { sanitizeRecipe } from '../src/schemas/recipe'
import { ZERO_AUDIO_FRAME, type AudioFrame } from '../src/features/audio/audioBus'
import {
  AUDIO_REACTION_STYLES,
  DEFAULT_AUDIO_STYLE,
  isAudioReactionStyle,
  resolveReaction,
} from '../src/features/audio/reaction'
import { breathCycles, hueTurns, resolveMotion, zoomBreathEnvelope } from '../src/graphics/renderer/motion'

function frame(patch: Partial<AudioFrame> = {}): AudioFrame {
  return { ...ZERO_AUDIO_FRAME, ...patch }
}

describe('composition render controls', () => {
  it('exposes a control for every render setting, with matching defaults', () => {
    const keys = new Set(RENDER_CONTROLS.map((c) => c.key))
    for (const [key, value] of Object.entries(DEFAULT_RENDER_SETTINGS)) {
      expect(keys.has(key as keyof typeof DEFAULT_RENDER_SETTINGS), `missing control for ${key}`).toBe(true)
      const control = RENDER_CONTROLS.find((c) => c.key === key)!
      expect(control.defaultValue, `default for ${key}`).toBe(value)
    }
    for (const key of ['breathZoom', 'breathCycle', 'colorCycle'] as const) {
      const control = RENDER_CONTROLS.find((c) => c.key === key)!
      expect(control.type).toBe('number')
      expect(control.min).toBeLessThan(control.max!)
    }
  })

  it('clamps the new motion settings and defaults them for older recipes', () => {
    const base = createRecipeFromPreset('auroraVeil')
    const wild = sanitizeRecipe({ ...base, render: { breathZoom: 9, breathCycle: 0, colorCycle: 9 } })
    expect(wild.render.breathZoom).toBe(0.5)
    expect(wild.render.breathCycle).toBe(2)
    expect(wild.render.colorCycle).toBe(1)

    const chosen = sanitizeRecipe({ ...base, render: { breathZoom: 0.24, breathCycle: 9, colorCycle: 0.35 } })
    expect(chosen.render.breathZoom).toBeCloseTo(0.24, 6)
    expect(chosen.render.breathCycle).toBe(9)
    expect(chosen.render.colorCycle).toBeCloseTo(0.35, 6)

    // A recipe authored before these settings existed gets the defaults (motion off, 6 s cycle).
    const legacy = sanitizeRecipe({ ...base, render: { ...DEFAULT_RENDER_SETTINGS, breathZoom: undefined, breathCycle: undefined, colorCycle: undefined } })
    expect(legacy.render.breathZoom).toBe(0)
    expect(legacy.render.breathCycle).toBe(6)
    expect(legacy.render.colorCycle).toBe(0)
  })
})

describe('breathing zoom motion', () => {
  it('snaps the requested cycle to whole breaths per loop', () => {
    expect(breathCycles(12, 6)).toBe(2)
    expect(breathCycles(14, 6)).toBe(2)
    expect(breathCycles(16, 6)).toBe(3)
    expect(breathCycles(30, 6)).toBe(5)
    expect(breathCycles(6, 30)).toBe(1)
    expect(breathCycles(12, 0)).toBeGreaterThanOrEqual(1)
  })

  it('eases in, holds at the top, eases out and holds at the base', () => {
    // One breath per loop: duration 12 s, cycle 12 s.
    const env = (p: number) => zoomBreathEnvelope(p, 12, 12)
    expect(env(0)).toBe(0)
    // Rising (0..0.3): smoothstep ease.
    expect(env(0.15)).toBeCloseTo(0.5, 6)
    expect(env(0.075)).toBeGreaterThan(0)
    expect(env(0.075)).toBeLessThan(0.5)
    // Held at the peak (0.3..0.5).
    expect(env(0.3)).toBe(1)
    expect(env(0.4)).toBe(1)
    expect(env(0.5)).toBe(1)
    // Falling (0.5..0.8).
    expect(env(0.65)).toBeCloseTo(0.5, 6)
    // Held at the base (0.8..1), including the loop seam.
    expect(env(0.8)).toBe(0)
    expect(env(0.9)).toBe(0)
    expect(env(0.9999)).toBe(0)
    expect(env(1)).toBe(0)
    // Monotonic rise and fall.
    let prev = 0
    for (let i = 1; i <= 30; i++) {
      const v = env(i / 100)
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9)
      prev = v
    }
  })

  it('repeats seamlessly with the loop and resets phase each breath', () => {
    // 2 breaths per 12 s loop.
    const env = (p: number) => zoomBreathEnvelope(p, 6, 12)
    for (const p of [0.05, 0.12, 0.2, 0.37, 0.6]) {
      expect(env(p + 0.5)).toBeCloseTo(env(p), 6)
    }
    expect(env(0.25)).toBe(1)
    expect(env(0.75)).toBe(1)
    expect(env(0.5)).toBe(0)
    expect(env(1)).toBe(0)
  })

  it('applies the breath depth on top of the base zoom only when enabled', () => {
    const off = resolveMotion({ ...DEFAULT_RENDER_SETTINGS, zoom: 1.2, breathZoom: 0 }, 0.4, 12)
    expect(off.zoom).toBeCloseTo(1.2, 6)
    expect(off.breath).toBe(0)

    const on = resolveMotion({ ...DEFAULT_RENDER_SETTINGS, zoom: 1.2, breathZoom: 0.3, breathCycle: 12 }, 0.4, 12)
    expect(on.breath).toBe(1)
    expect(on.zoom).toBeCloseTo(1.2 * 1.3, 6)

    const base = resolveMotion({ ...DEFAULT_RENDER_SETTINGS, zoom: 1.2, breathZoom: 0.3, breathCycle: 12 }, 0.9, 12)
    expect(base.breath).toBe(0)
    expect(base.zoom).toBeCloseTo(1.2, 6)
  })
})

describe('colour cycle motion', () => {
  it('keeps colours fixed at 0 and wraps hue turns over the loop', () => {
    expect(hueTurns(0.42, 0)).toBe(0)
    expect(hueTurns(0.42, -1)).toBe(0)
    expect(hueTurns(0.25, 1)).toBeCloseTo(0.25, 6)
    expect(hueTurns(0.5, 0.5)).toBeCloseTo(0.25, 6)
    expect(hueTurns(0.75, 2)).toBeCloseTo(0.5, 6)
    expect(hueTurns(1, 1)).toBeCloseTo(0, 6)
    expect(hueTurns(-0.25, 1)).toBeCloseTo(0.75, 6)
  })

  it('flows seamlessly across the loop seam', () => {
    const a = hueTurns(0.001, 1)
    const b = hueTurns(0.999, 1)
    const wrapped = Math.min(a, 1 - b)
    expect(wrapped).toBeLessThan(0.01)
    expect(resolveMotion({ ...DEFAULT_RENDER_SETTINGS, colorCycle: 0.5 }, 0.5, 12).hueTurns).toBeCloseTo(0.25, 6)
    expect(resolveMotion({ ...DEFAULT_RENDER_SETTINGS, colorCycle: 0 }, 0.5, 12).hueTurns).toBe(0)
  })
})

describe('music reaction styles', () => {
  const styles: AudioReactionStyle[] = ['zoom', 'shape', 'glow']

  it('offers three documented styles and a valid default', () => {
    expect(AUDIO_REACTION_STYLES.map((s) => s.id)).toEqual(styles)
    for (const s of AUDIO_REACTION_STYLES) {
      expect(s.label.length).toBeGreaterThan(0)
      expect(s.hint.length).toBeGreaterThan(0)
      expect(s.description.length).toBeGreaterThan(20)
    }
    expect(isAudioReactionStyle(DEFAULT_AUDIO_STYLE)).toBe(true)
    expect(isAudioReactionStyle('zoom')).toBe(true)
    expect(isAudioReactionStyle('bogus')).toBe(false)
    expect(isAudioReactionStyle(undefined)).toBe(false)
  })

  it('is completely inert without audio for every style', () => {
    for (const style of styles) {
      const r = resolveReaction(frame(), style)
      expect(r.zoom).toBe(1)
      expect(r.bloom).toBe(1)
      expect(r.lift).toBe(1)
      expect(r.saturation).toBe(0)
      expect(r.layer).toEqual(ZERO_AUDIO_FRAME)
    }
  })

  it('shape style reproduces the classic full reaction', () => {
    const f = frame({ bass: 0.6, low: 0.4, mid: 0.5, high: 0.7, air: 0.3, level: 0.8, beat: 0.9, flux: 0.4 })
    const r = resolveReaction(f, 'shape')
    expect(r.layer).toEqual(f)
    expect(r.zoom).toBe(1)
    expect(r.bloom).toBeCloseTo(1 + 0.45 * 0.9 + 0.2 * 0.6 + 0.1 * 0.8, 6)
    expect(r.lift).toBeCloseTo(1 + 0.07 * 0.8 + 0.035 * 0.6, 6)
    expect(r.saturation).toBeCloseTo(0.12 * 0.7, 6)
  })

  it('zoom style punches the framing in while damping layer shape audio', () => {
    for (const beat of [0.3, 0.7, 1]) {
      const f = frame({ bass: 0.8, high: 0.6, level: 0.7, beat })
      const r = resolveReaction(f, 'zoom')
      expect(r.zoom).toBeGreaterThan(1)
      expect(r.layer.bass).toBeCloseTo(f.bass * 0.3, 6)
      expect(r.layer.beat).toBeCloseTo(f.beat * 0.3, 6)
      expect(r.layer.high).toBeCloseTo(f.high * 0.3, 6)
      expect(r.bloom).toBeGreaterThan(1)
      expect(r.lift).toBeGreaterThan(1)
    }
    const quiet = resolveReaction(frame({ beat: 0.3 }), 'zoom').zoom
    const loud = resolveReaction(frame({ beat: 1 }), 'zoom').zoom
    expect(loud).toBeGreaterThan(quiet)
    // Strong beats never push the camera past its safety cap.
    expect(resolveReaction(frame({ bass: 5, level: 5, beat: 5 }), 'zoom').zoom).toBeLessThanOrEqual(1.2)
  })

  it('glow style leaves the framing and shape alone and swells light instead', () => {
    const f = frame({ bass: 0.6, high: 0.8, level: 0.7, beat: 0.9 })
    const r = resolveReaction(f, 'glow')
    expect(r.zoom).toBe(1)
    expect(r.layer.bass).toBeCloseTo(f.bass * 0.15, 6)
    expect(r.bloom).toBeGreaterThan(resolveReaction(f, 'shape').bloom)
    expect(r.lift).toBeGreaterThan(resolveReaction(f, 'zoom').lift)
    expect(r.saturation).toBeCloseTo(0.2 * f.high, 6)
    expect(resolveReaction(frame({ bass: 5, level: 5, beat: 5, high: 5 }), 'glow').zoom).toBe(1)
  })
})
