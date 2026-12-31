// Time-based composition motion shared by the renderer and unit tests.
//
// Both effects are deterministic functions of the loop phase, so preview,
// thumbnails, PNG stills and WebM recordings all agree, pausing freezes them
// (nothing animates while the transport is stopped), and a full turn of the
// loop returns to the starting frame without a jump.

import type { RenderSettings } from '../../types'
import { clamp } from '../../utils/rng'

/** Breath shape: 30 % ease in, 20 % held at the top, 30 % ease out, 20 % held at the base. */
export const ZOOM_BREATH_RISE = 0.3
export const ZOOM_BREATH_HOLD_HIGH = 0.2
export const ZOOM_BREATH_FALL = 0.3

export interface MotionFrame {
  /** Framing zoom including the base zoom and any breathing zoom (no audio). */
  zoom: number
  /** Breath envelope 0..1 at this phase. */
  breath: number
  /** Hue rotation for the final grade, in turns (0..1). */
  hueTurns: number
}

function smooth(t: number): number {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

function fract(x: number): number {
  return x - Math.floor(x)
}

/**
 * Number of whole breath cycles per loop. Rounding the loop length over the
 * requested cycle keeps the breathing periodic over the loop (no jump when the
 * animation wraps).
 */
export function breathCycles(durationSeconds: number, cycleSeconds: number): number {
  const duration = Number.isFinite(durationSeconds) ? Math.max(0.5, durationSeconds) : 12
  const cycle = Number.isFinite(cycleSeconds) ? Math.max(0.5, cycleSeconds) : 6
  return Math.max(1, Math.round(duration / cycle))
}

/**
 * Trapezoidal zoom envelope over the loop: eases from the base zoom to the
 * peak, holds there, eases back down and holds at the base. Always 0 at phase 0
 * and phase 1, so loops wrap seamlessly.
 */
export function zoomBreathEnvelope(phase: number, cycleSeconds: number, durationSeconds: number): number {
  const cycles = breathCycles(durationSeconds, cycleSeconds)
  const c = fract(phase * cycles)
  const riseEnd = ZOOM_BREATH_RISE
  const highEnd = riseEnd + ZOOM_BREATH_HOLD_HIGH
  const fallEnd = highEnd + ZOOM_BREATH_FALL
  if (c < riseEnd) return smooth(c / riseEnd)
  if (c < highEnd) return 1
  if (c < fallEnd) return 1 - smooth((c - highEnd) / ZOOM_BREATH_FALL)
  return 0
}

/** Hue drift in turns (0..1) for the final grade. */
export function hueTurns(phase: number, turnsPerLoop: number): number {
  if (!Number.isFinite(turnsPerLoop) || turnsPerLoop <= 0) return 0
  const p = Number.isFinite(phase) ? phase : 0
  return fract(p * turnsPerLoop)
}

/** Resolve the static/time-based framing zoom and hue drift for a rendered frame. */
export function resolveMotion(
  render: Pick<RenderSettings, 'zoom' | 'breathZoom' | 'breathCycle' | 'colorCycle'>,
  phase: number,
  durationSeconds: number,
): MotionFrame {
  const p = Number.isFinite(phase) ? phase : 0
  const depth = Number.isFinite(render.breathZoom) ? Math.max(0, render.breathZoom) : 0
  const breath = depth > 0 ? zoomBreathEnvelope(p, render.breathCycle, durationSeconds) : 0
  const base = Number.isFinite(render.zoom) ? render.zoom : 1
  return {
    zoom: base * (1 + depth * breath),
    breath,
    hueTurns: hueTurns(p, render.colorCycle),
  }
}
