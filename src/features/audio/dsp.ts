// Pure audio-analysis DSP used by the music-reactivity engine.
// Kept free of Web Audio / DOM APIs so it can be unit-tested in Node.

import { clamp } from '../../utils/rng'
import { ZERO_AUDIO_FRAME, type AudioFrame } from './audioBus'

export const BAND_RANGES: [number, number][] = [
  [20, 140],
  [140, 400],
  [400, 2000],
  [2000, 8000],
  [8000, 16000],
]

export interface BandAverages {
  bass: number
  low: number
  mid: number
  high: number
  air: number
  total: number
}

const BAND_KEYS = ['bass', 'low', 'mid', 'high', 'air'] as const

/** Average linear FFT magnitude (0..1) for each of the five perceptual bands. */
export function bandAverages(freq: Uint8Array, sampleRate: number): BandAverages {
  const bins = freq.length
  const nyquist = sampleRate / 2
  const out: BandAverages = { bass: 0, low: 0, mid: 0, high: 0, air: 0, total: 0 }
  if (bins === 0 || nyquist <= 0) return out
  for (let k = 0; k < BAND_RANGES.length; k++) {
    const [lo, hi] = BAND_RANGES[k]
    const start = Math.max(1, Math.min(bins - 1, Math.floor((lo / nyquist) * bins)))
    let end = Math.max(start, Math.min(bins - 1, Math.ceil((hi / nyquist) * bins)))
    if (end < start) end = start
    let sum = 0
    let count = 0
    for (let i = start; i <= end; i++) {
      sum += freq[i]
      count++
    }
    out[BAND_KEYS[k]] = count > 0 ? sum / count / 255 : 0
  }
  out.total = clamp(out.bass * 0.3 + out.low * 0.25 + out.mid * 0.25 + out.high * 0.15 + out.air * 0.05, 0, 1)
  return out
}

/** RMS amplitude of a byte time-domain waveform (128 = silence), scaled so loud passages approach 1. */
export function timeDomainRms(time: Uint8Array): number {
  if (time.length === 0) return 0
  let sum = 0
  for (let i = 0; i < time.length; i++) {
    const v = (time[i] - 128) / 128
    sum += v * v
  }
  return Math.sqrt(sum / time.length)
}

const FLOOR = 0.07

type PeakKey = 'bass' | 'low' | 'mid' | 'high' | 'air' | 'level'

/**
 * Stateful analyser: adaptive per-band AGC, attack/release envelopes, spectral
 * flux and bass-onset beat detection. Feed it consecutive analyser frames and it
 * returns normalized reactivity values in 0..1.
 */
export class AudioAnalyzer {
  private peaks: Record<PeakKey, number> = {
    bass: FLOOR,
    low: FLOOR,
    mid: FLOOR,
    high: FLOOR,
    air: FLOOR,
    level: FLOOR,
  }
  private values: AudioFrame = { ...ZERO_AUDIO_FRAME }
  private spec: Float32Array = new Float32Array(0)
  private bassHistory: number[] = []
  private prevEnergy = 0
  private sinceBeat = 99
  private beatEnv = 0
  private beatCount = 0

  reset() {
    this.peaks = { bass: FLOOR, low: FLOOR, mid: FLOOR, high: FLOOR, air: FLOOR, level: FLOOR }
    this.values = { ...ZERO_AUDIO_FRAME }
    this.spec = new Float32Array(0)
    this.bassHistory = []
    this.prevEnergy = 0
    this.sinceBeat = 99
    this.beatEnv = 0
    this.beatCount = 0
  }

  /** Total beats detected since the last reset (useful for tests/diagnostics). */
  get detectedBeats(): number {
    return this.beatCount
  }

  process(freq: Uint8Array, time: Uint8Array, sampleRate: number, dt: number): AudioFrame {
    const t = clamp(Number.isFinite(dt) ? dt : 0.016, 1 / 240, 0.1)
    const bands = bandAverages(freq, sampleRate)
    const rms = clamp(timeDomainRms(time) * 3.2, 0, 1)
    const peakDecay = Math.exp(-t / 3.5)
    const norm = (key: PeakKey, raw: number): number => {
      this.peaks[key] = Math.max(FLOOR, raw, this.peaks[key] * peakDecay)
      return clamp((raw - FLOOR * 0.55) / Math.max(0.07, this.peaks[key] - FLOOR * 0.55), 0, 1)
    }

    const targetBass = norm('bass', bands.bass)
    const targetLow = norm('low', bands.low)
    const targetMid = norm('mid', bands.mid)
    const targetHigh = norm('high', bands.high)
    const targetAir = norm('air', bands.air)
    const targetLevel = norm('level', rms)

    // Spectral flux: positive change in the normalized spectrum.
    if (this.spec.length !== freq.length) this.spec = new Float32Array(freq.length)
    let flux = 0
    for (let i = 0; i < freq.length; i++) {
      const current = freq[i] / 255
      const diff = current - this.spec[i]
      if (diff > 0) flux += diff
      this.spec[i] = current
    }
    const targetFlux = clamp((flux / Math.max(1, freq.length)) * 14, 0, 1)

    // Beat detection on raw (pre-normalised) bass against a rolling local average.
    this.sinceBeat += 1
    let triggered = 0
    const history = this.bassHistory
    if (history.length >= 18) {
      let sum = 0
      for (let i = 0; i < history.length; i++) sum += history[i]
      const avg = sum / history.length
      let variance = 0
      for (let i = 0; i < history.length; i++) variance += (history[i] - avg) * (history[i] - avg)
      const std = Math.sqrt(variance / history.length)
      const threshold = avg * 1.22 + 0.035 + std * 0.6
      if (bands.bass > threshold && bands.bass > this.prevEnergy * 1.06 + 0.008 && this.sinceBeat > 8) {
        triggered = clamp(0.62 + (bands.bass - avg) * 3.0, 0.65, 1)
        this.sinceBeat = 0
        this.beatCount += 1
      }
    }
    history.push(bands.bass)
    if (history.length > 43) history.shift()
    this.prevEnergy = bands.bass
    this.beatEnv = Math.max(this.beatEnv * Math.exp(-t / 0.15), triggered)

    const follow = (cur: number, target: number, attack = 0.03, release = 0.16): number =>
      cur + (target - cur) * (1 - Math.exp(-t / (target > cur ? attack : release)))

    const v = this.values
    v.bass = follow(v.bass, targetBass)
    v.low = follow(v.low, targetLow)
    v.mid = follow(v.mid, targetMid)
    v.high = follow(v.high, targetHigh, 0.025, 0.13)
    v.air = follow(v.air, targetAir, 0.025, 0.12)
    v.level = follow(v.level, targetLevel, 0.035, 0.18)
    v.flux = follow(v.flux, targetFlux, 0.02, 0.12)
    v.beat = clamp(this.beatEnv, 0, 1)
    return v
  }
}

// ---------------------------------------------------------------------------
// Built-in demo loop: a short, seamless 112 BPM synth groove (kick, snare,
// hats, bass, pad, sparkle arpeggio) so anyone can preview music reactivity
// immediately, without sharing system audio or finding a music file.
// ---------------------------------------------------------------------------

export const DEMO_BPM = 112
export const DEMO_BEATS = 16

function pseudoNoise(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1
}

export function generateDemoLoop(sampleRate: number): Float32Array<ArrayBuffer> {
  const sr = Math.max(8000, Math.round(sampleRate))
  const beat = 60 / DEMO_BPM
  const length = Math.round(beat * DEMO_BEATS * sr)
  const out: Float32Array<ArrayBuffer> = new Float32Array(length)
  const twoPi = Math.PI * 2
  const add = (startSec: number, durSec: number, fn: (t: number, i: number) => number) => {
    const start = Math.round(startSec * sr)
    const count = Math.max(1, Math.round(durSec * sr))
    for (let i = 0; i < count; i++) {
      const idx = (((start + i) % length) + length) % length
      out[idx] += fn(i / sr, i)
    }
  }

  // Four-on-the-floor kick (strong bass transients drive beat detection).
  for (let b = 0; b < DEMO_BEATS; b++) {
    add(b * beat, 0.34, (t) => {
      const f = 47 + 105 * Math.exp(-t * 34)
      const env = Math.exp(-t * 10.5) * Math.min(1, t / 0.003)
      return 0.86 * Math.sin(twoPi * f * t) * env
    })
  }

  // Snare / clap on beats 2 and 4.
  for (let b = 1; b < DEMO_BEATS; b += 2) {
    add(b * beat, 0.18, (t, i) => {
      const env = Math.exp(-t * 24) * Math.min(1, t / 0.002)
      return 0.3 * pseudoNoise(i * 7919 + b * 131) * env
    })
  }

  // Off-beat hats plus quiet sixteenth ghost hats for the air band.
  for (let h = 0; h < DEMO_BEATS * 4; h++) {
    const pos = (h * beat) / 4
    const isOff = h % 4 === 2
    const isGhost = h % 4 === 1 || h % 4 === 3
    if (!isOff && !isGhost) continue
    const gain = isOff ? 0.22 : 0.07
    add(pos, 0.07, (t, i) => {
      const env = Math.exp(-t * (isOff ? 58 : 90))
      return gain * pseudoNoise(i * 3571 + h * 977 + 17) * env
    })
  }

  // Bass line (A minor-ish).
  const roots = [55, 55, 65.41, 55, 49, 49, 65.41, 82.41]
  for (let b = 0; b < DEMO_BEATS; b++) {
    const f = roots[b % roots.length]
    const dur = beat * 0.94
    add(b * beat, dur, (t) => {
      const env = Math.min(1, t / 0.012) * Math.exp(-t * 1.7) * Math.min(1, Math.max(0, (dur - t) / 0.03))
      const s =
        Math.sin(twoPi * f * t) +
        0.4 * Math.sin(twoPi * f * 2 * t) +
        0.2 * Math.sin(twoPi * f * 3 * t) +
        0.08 * Math.sin(twoPi * f * 4 * t)
      return 0.3 * s * env
    })
  }

  // Warm pad chords, four beats each.
  const chords = [
    [220, 261.63, 329.63],
    [174.61, 220, 261.63],
    [261.63, 329.63, 392],
    [196, 246.94, 293.66],
  ]
  chords.forEach((chord, ci) => {
    const dur = 4 * beat
    chord.forEach((f, ni) => {
      add(ci * dur, dur, (t) => {
        const env = Math.min(1, t / 0.45) * Math.min(1, Math.max(0, (dur - t) / 0.5))
        const s =
          Math.sin(twoPi * f * t + ni * 0.7) + 0.3 * Math.sin(twoPi * f * 2 * t + ni) + 0.12 * Math.sin(twoPi * f * 3 * t)
        return 0.055 * s * env
      })
    })
  })

  // Sparkle arpeggio (mostly 1–8 kHz) on eighth notes.
  const arp = [1046.5, 1318.5, 1568, 2093, 1318.5, 1760, 2093, 2637]
  for (let i = 0; i < DEMO_BEATS * 2; i++) {
    const f = arp[i % arp.length]
    add((i * beat) / 2, 0.22, (t) => {
      const env = Math.exp(-t * 20) * Math.min(1, t / 0.003)
      const s =
        Math.sin(twoPi * f * t) + 0.35 * Math.sin(twoPi * f * 2 * t) + 0.15 * Math.sin(twoPi * f * 3 * t)
      return 0.075 * s * env
    })
  }

  // Soft saturation + peak normalisation so the first loud beat can never clip.
  let peak = 0
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.tanh(out[i] * 1.05)
    peak = Math.max(peak, Math.abs(out[i]))
  }
  if (peak > 0.92) {
    const g = 0.92 / peak
    for (let i = 0; i < out.length; i++) out[i] *= g
  }
  return out
}
