// Shared, allocation-free bridge between the audio analysis loop and the
// renderer / metering UI. The renderer reads this object every frame without
// going through React state, so 60 fps audio reactivity never re-renders the UI.

export interface AudioFrame {
  /** Low bass energy 20-140 Hz, normalized 0..1 */
  bass: number
  /** Low-mid warmth 140-400 Hz */
  low: number
  /** Midrange presence 400-2000 Hz */
  mid: number
  /** Highs 2-8 kHz */
  high: number
  /** Air / sparkle 8-16 kHz */
  air: number
  /** Overall loudness envelope from the time-domain waveform */
  level: number
  /** Decaying beat envelope triggered by bass onsets */
  beat: number
  /** Spectral flux (how much the spectrum is changing) */
  flux: number
}

export const ZERO_AUDIO_FRAME: AudioFrame = Object.freeze({
  bass: 0,
  low: 0,
  mid: 0,
  high: 0,
  air: 0,
  level: 0,
  beat: 0,
  flux: 0,
})

export type AudioSourceMode = 'system' | 'input' | 'file' | 'demo'

export interface AudioBusState {
  active: boolean
  mode: AudioSourceMode | null
  label: string
  frame: AudioFrame
}

export const audioBus: AudioBusState = {
  active: false,
  mode: null,
  label: '',
  frame: { ...ZERO_AUDIO_FRAME },
}

export function resetAudioBus() {
  audioBus.active = false
  audioBus.mode = null
  audioBus.label = ''
  Object.assign(audioBus.frame, ZERO_AUDIO_FRAME)
}

function clampAudio(v: number, max: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.max(0, Math.min(max, v))
}

/** Scale a raw bus frame by the user's reactivity intensity, capped for shader stability. */
export function scaleAudioFrame(frame: AudioFrame, intensity: number): AudioFrame {
  const k = Number.isFinite(intensity) ? Math.max(0, Math.min(2.5, intensity)) : 1
  return {
    bass: clampAudio(frame.bass * k, 1.8),
    low: clampAudio(frame.low * k, 1.8),
    mid: clampAudio(frame.mid * k, 1.8),
    high: clampAudio(frame.high * k, 1.8),
    air: clampAudio(frame.air * k, 1.8),
    level: clampAudio(frame.level * k, 1.8),
    beat: clampAudio(frame.beat * k, 1.8),
    flux: clampAudio(frame.flux * k, 1.8),
  }
}

/** Snapshot of what the artwork is reacting to right now (for matching PNG stills). */
export function getActiveAudioSnapshot(reactEnabled: boolean, intensity: number): AudioFrame | null {
  if (!reactEnabled || !audioBus.active) return null
  return scaleAudioFrame(audioBus.frame, intensity)
}
