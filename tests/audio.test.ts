import { describe, expect, it } from 'vitest'
import { AudioAnalyzer, BAND_RANGES, DEMO_BEATS, DEMO_BPM, bandAverages, generateDemoLoop, timeDomainRms } from '../src/features/audio/dsp'
import { ZERO_AUDIO_FRAME, audioBus, getActiveAudioSnapshot, resetAudioBus, scaleAudioFrame, type AudioFrame } from '../src/features/audio/audioBus'

type BandName = 'bass' | 'low' | 'mid' | 'high' | 'air'

function spectrum(sampleRate: number, bins: number, levels: Partial<Record<BandName, number>>): Uint8Array {
  const freq = new Uint8Array(bins)
  const nyquist = sampleRate / 2
  for (let i = 1; i < bins; i++) {
    const hz = (i / bins) * nyquist
    for (let b = 0; b < BAND_RANGES.length; b++) {
      const [lo, hi] = BAND_RANGES[b]
      const name = (['bass', 'low', 'mid', 'high', 'air'] as BandName[])[b]
      if (hz >= lo && hz <= hi) {
        freq[i] = levels[name] ?? 0
        break
      }
    }
  }
  return freq
}

function silentWave(length = 2048): Uint8Array {
  const t = new Uint8Array(length)
  t.fill(128)
  return t
}

function loudWave(length = 2048, amplitude = 90): Uint8Array {
  const t = new Uint8Array(length)
  for (let i = 0; i < length; i++) t[i] = Math.max(0, Math.min(255, Math.round(128 + Math.sin(i * 0.31) * amplitude)))
  return t
}

describe('audio DSP helpers', () => {
  it('maps FFT bins into the five perceptual bands', () => {
    const sr = 48000
    const bins = 1024
    const onlyBass = bandAverages(spectrum(sr, bins, { bass: 255 }), sr)
    // FFT bin boundaries are quantised, so allow tiny leakage between adjacent bands.
    expect(onlyBass.bass).toBeGreaterThan(0.8)
    expect(onlyBass.mid).toBeLessThan(0.05)
    expect(onlyBass.high).toBe(0)
    expect(onlyBass.air).toBe(0)

    const mixed = bandAverages(spectrum(sr, bins, { bass: 255, low: 128, mid: 64, high: 200, air: 255 }), sr)
    expect(mixed.bass).toBeGreaterThan(mixed.mid)
    expect(mixed.low).toBeGreaterThan(0.35)
    expect(mixed.low).toBeLessThan(0.65)
    expect(mixed.high).toBeGreaterThan(0.6)
    expect(mixed.high).toBeLessThan(0.95)
    expect(mixed.air).toBeGreaterThan(0.8)
    expect(mixed.total).toBeGreaterThan(0.4)
    expect(mixed.total).toBeLessThanOrEqual(1)

    expect(bandAverages(new Uint8Array(0), sr).total).toBe(0)
    expect(bandAverages(new Uint8Array(bins), sr).total).toBe(0)
  })

  it('measures RMS loudness from a byte waveform', () => {
    expect(timeDomainRms(silentWave())).toBe(0)
    const loud = timeDomainRms(loudWave(2048, 90))
    expect(loud).toBeGreaterThan(0.4)
    expect(loud).toBeLessThanOrEqual(0.75)
    expect(timeDomainRms(new Uint8Array(0))).toBe(0)
  })
})

describe('AudioAnalyzer', () => {
  const sr = 48000
  const bins = 1024
  const dt = 1 / 60

  it('stays silent on silent input', () => {
    const a = new AudioAnalyzer()
    const freq = spectrum(sr, bins, {})
    let last: AudioFrame = ZERO_AUDIO_FRAME
    for (let i = 0; i < 80; i++) last = a.process(freq, silentWave(), sr, dt)
    for (const k of Object.keys(ZERO_AUDIO_FRAME) as (keyof AudioFrame)[]) {
      expect(last[k]).toBeLessThan(0.02)
    }
    expect(a.detectedBeats).toBe(0)
  })

  it('normalizes a sustained band and responds with all values in 0..1', () => {
    const a = new AudioAnalyzer()
    const freq = spectrum(sr, bins, { bass: 180, low: 120, mid: 100, high: 90, air: 80 })
    let f: AudioFrame = ZERO_AUDIO_FRAME
    for (let i = 0; i < 90; i++) f = a.process(freq, loudWave(), sr, dt)
    expect(f.bass).toBeGreaterThan(0.6)
    expect(f.low).toBeGreaterThan(0.4)
    expect(f.mid).toBeGreaterThan(0.4)
    expect(f.high).toBeGreaterThan(0.4)
    expect(f.air).toBeGreaterThan(0.4)
    expect(f.level).toBeGreaterThan(0.5)
    for (const k of Object.keys(f) as (keyof AudioFrame)[]) {
      expect(f[k]).toBeGreaterThanOrEqual(0)
      expect(f[k]).toBeLessThanOrEqual(1)
    }
  })

  it('adapts its automatic gain so quiet music still drives the visuals', () => {
    const a = new AudioAnalyzer()
    const quiet = spectrum(sr, bins, { bass: 70, mid: 60 })
    let f: AudioFrame = ZERO_AUDIO_FRAME
    for (let i = 0; i < 120; i++) f = a.process(quiet, loudWave(2048, 40), sr, dt)
    expect(f.bass).toBeGreaterThan(0.5)
    expect(f.mid).toBeGreaterThan(0.4)
  })

  it('detects bass beats and decays the beat envelope afterwards', () => {
    const a = new AudioAnalyzer()
    const quiet = spectrum(sr, bins, { bass: 45, mid: 40, high: 30 })
    const kick = spectrum(sr, bins, { bass: 250, low: 160, mid: 60, high: 60, air: 40 })
    let f: AudioFrame = ZERO_AUDIO_FRAME
    // Establish a local history at a steady low level.
    for (let i = 0; i < 50; i++) f = a.process(quiet, loudWave(2048, 40), sr, dt)
    const beatsBefore = a.detectedBeats
    // Kick onset.
    f = a.process(kick, loudWave(2048, 120), sr, dt)
    expect(a.detectedBeats).toBeGreaterThan(beatsBefore)
    expect(f.beat).toBeGreaterThan(0.55)
    const onBeat = f.beat
    // Following quiet frames: the envelope must decay.
    for (let i = 0; i < 30; i++) f = a.process(quiet, loudWave(2048, 40), sr, dt)
    expect(f.beat).toBeLessThan(onBeat * 0.35)
    // A constant loud tone must not be mistaken for an endless stream of beats.
    const constant = spectrum(sr, bins, { bass: 200 })
    const b = new AudioAnalyzer()
    for (let i = 0; i < 180; i++) b.process(constant, loudWave(), sr, dt)
    expect(b.detectedBeats).toBeLessThanOrEqual(2)
  })

  it('raises spectral flux when the spectrum changes', () => {
    const a = new AudioAnalyzer()
    const s1 = spectrum(sr, bins, { bass: 100, mid: 30 })
    const s2 = spectrum(sr, bins, { bass: 100, mid: 220, high: 200 })
    let f: AudioFrame = ZERO_AUDIO_FRAME
    for (let i = 0; i < 40; i++) f = a.process(s1, loudWave(), sr, dt)
    const fluxSteady = f.flux
    f = a.process(s2, loudWave(), sr, dt)
    expect(f.flux).toBeGreaterThan(fluxSteady + 0.1)
  })

  it('resets cleanly', () => {
    const a = new AudioAnalyzer()
    const freq = spectrum(sr, bins, { bass: 220, high: 200 })
    for (let i = 0; i < 40; i++) a.process(freq, loudWave(), sr, dt)
    a.reset()
    expect(a.detectedBeats).toBe(0)
    const f = a.process(spectrum(sr, bins, {}), silentWave(), sr, dt)
    expect(f.bass).toBeLessThan(0.2)
    expect(f.beat).toBe(0)
  })
})

describe('built-in demo loop generator', () => {
  it('creates a finite, normalized, seamless-length groove with energy in every section', () => {
    const sr = 44100
    const data = generateDemoLoop(sr)
    const expectedLength = Math.round((60 / DEMO_BPM) * DEMO_BEATS * sr)
    expect(data.length).toBe(expectedLength)
    let peak = 0
    let sumSq = 0
    let nonZero = 0
    for (let i = 0; i < data.length; i++) {
      const v = data[i]
      expect(Number.isFinite(v)).toBe(true)
      const a = Math.abs(v)
      if (a > peak) peak = a
      sumSq += v * v
      if (a > 0.01) nonZero++
    }
    expect(peak).toBeGreaterThan(0.5)
    expect(peak).toBeLessThanOrEqual(0.921)
    expect(Math.sqrt(sumSq / data.length)).toBeGreaterThan(0.08)
    expect(nonZero / data.length).toBeGreaterThan(0.7)
    // Deterministic.
    const again = generateDemoLoop(sr)
    expect(again.length).toBe(data.length)
    expect(again[1234]).toBe(data[1234])
    expect(again[50000]).toBe(data[50000])
  })
})

describe('audio bus helpers', () => {
  it('scales by intensity and clamps extreme values', () => {
    const frame: AudioFrame = { bass: 0.6, low: 0.5, mid: 0.4, high: 0.3, air: 0.2, level: 0.7, beat: 0.8, flux: 0.5 }
    const doubled = scaleAudioFrame(frame, 2)
    expect(doubled.bass).toBeCloseTo(1.2, 5)
    expect(doubled.beat).toBeCloseTo(1.6, 5)
    const clamped = scaleAudioFrame({ ...frame, bass: 1, beat: 1 }, 2.5)
    expect(clamped.bass).toBe(1.8)
    expect(clamped.beat).toBe(1.8)
    const zero = scaleAudioFrame(frame, 0)
    expect(zero.bass).toBe(0)
    expect(scaleAudioFrame(frame, NaN).bass).toBeCloseTo(frame.bass, 5)
  })

  it('only produces a snapshot while reactivity is enabled and a source is active', () => {
    resetAudioBus()
    expect(getActiveAudioSnapshot(true, 1)).toBeNull()
    audioBus.active = true
    audioBus.mode = 'demo'
    audioBus.label = 'Built-in demo loop'
    audioBus.frame.bass = 0.5
    expect(getActiveAudioSnapshot(false, 1)).toBeNull()
    const snap = getActiveAudioSnapshot(true, 2)
    expect(snap?.bass).toBeCloseTo(1.0, 5)
    resetAudioBus()
    expect(audioBus.active).toBe(false)
    expect(audioBus.frame.bass).toBe(0)
    expect(getActiveAudioSnapshot(true, 1)).toBeNull()
  })
})
