// Music-reactivity styles. The same audio frame can drive the artwork in very
// different ways; these weights turn one analysed frame into the values the
// renderer needs, and are kept pure so they can be unit-tested.

import type { AudioReactionStyle } from '../../types'
import { clamp } from '../../utils/rng'
import { scaleAudioFrame, type AudioFrame } from './audioBus'

export const DEFAULT_AUDIO_STYLE: AudioReactionStyle = 'zoom'

export interface AudioReactionStyleInfo {
  id: AudioReactionStyle
  label: string
  hint: string
  description: string
}

export const AUDIO_REACTION_STYLES: AudioReactionStyleInfo[] = [
  {
    id: 'zoom',
    label: 'Zoom pulse',
    hint: 'Beat-driven camera push',
    description:
      'Beats punch the whole frame in while each preset keeps only a gentle shape response. Clean on particles, fields and layered scenes.',
  },
  {
    id: 'shape',
    label: 'Shape + light',
    hint: 'Full per-preset reaction',
    description:
      'Every preset ripples, bends and flashes at full strength — the classic look. Strongest on fields, busiest on particles.',
  },
  {
    id: 'glow',
    label: 'Light pulse',
    hint: 'Glow & colour only',
    description: 'The geometry stays still; only bloom, brightness and saturation breathe with the music.',
  },
]

export interface ReactionWeights {
  /** Multiplier applied to the audio values sent to layer shaders (shape reactions). */
  layerGain: number
  /** Global framing zoom punch: extra zoom = beat + bass + level terms. */
  zoomBeat: number
  zoomBass: number
  zoomLevel: number
  /** Bloom strength swell. */
  bloomBeat: number
  bloomBass: number
  bloomLevel: number
  /** Final-grade exposure lift. */
  liftLevel: number
  liftBass: number
  liftBeat: number
  /** Extra saturation driven by the highs. */
  satHigh: number
}

export const REACTION_WEIGHTS: Record<AudioReactionStyle, ReactionWeights> = {
  // Classic behaviour: layers react fully, the final grade and bloom add punch.
  shape: {
    layerGain: 1,
    zoomBeat: 0,
    zoomBass: 0,
    zoomLevel: 0,
    bloomBeat: 0.45,
    bloomBass: 0.2,
    bloomLevel: 0.1,
    liftLevel: 0.07,
    liftBass: 0.035,
    liftBeat: 0,
    satHigh: 0.12,
  },
  // Camera-style react: beats push the framing in, shapes only get a hint of movement.
  zoom: {
    layerGain: 0.3,
    zoomBeat: 0.055,
    zoomBass: 0.015,
    zoomLevel: 0.006,
    bloomBeat: 0.38,
    bloomBass: 0.16,
    bloomLevel: 0.08,
    liftLevel: 0.085,
    liftBass: 0.035,
    liftBeat: 0.035,
    satHigh: 0.1,
  },
  // Light-only react: minimal layer audio, stronger bloom/exposure/saturation swell.
  glow: {
    layerGain: 0.15,
    zoomBeat: 0,
    zoomBass: 0,
    zoomLevel: 0,
    bloomBeat: 0.9,
    bloomBass: 0.35,
    bloomLevel: 0.2,
    liftLevel: 0.15,
    liftBass: 0.08,
    liftBeat: 0.1,
    satHigh: 0.2,
  },
}

export interface ReactionFrame {
  /** Audio frame forwarded to layer shaders. */
  layer: AudioFrame
  /** Global framing zoom multiplier from the beat (1 = no zoom punch). */
  zoom: number
  /** UnrealBloom strength multiplier (1 = base bloom). */
  bloom: number
  /** Exposure multiplier applied in the final grade. */
  lift: number
  /** Extra saturation added in the final grade. */
  saturation: number
}

export function isAudioReactionStyle(value: unknown): value is AudioReactionStyle {
  return value === 'zoom' || value === 'shape' || value === 'glow'
}

/** Resolve one (already intensity-scaled) audio frame into renderer parameters. */
export function resolveReaction(frame: AudioFrame, style: AudioReactionStyle): ReactionFrame {
  const w = REACTION_WEIGHTS[style] ?? REACTION_WEIGHTS[DEFAULT_AUDIO_STYLE]
  const step = (v: number) => (Number.isFinite(v) ? Math.max(0, v) : 0)
  const beat = step(frame.beat)
  const bass = step(frame.bass)
  const level = step(frame.level)
  const high = step(frame.high)
  return {
    layer: scaleAudioFrame(frame, w.layerGain),
    zoom: clamp(1 + w.zoomBeat * beat + w.zoomBass * bass + w.zoomLevel * level, 1, 1.2),
    bloom: clamp(1 + w.bloomBeat * beat + w.bloomBass * bass + w.bloomLevel * level, 1, 2.6),
    lift: clamp(1 + w.liftLevel * level + w.liftBass * bass + w.liftBeat * beat, 1, 1.6),
    saturation: clamp(w.satHigh * high, 0, 0.4),
  }
}
