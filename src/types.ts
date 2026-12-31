// Core typed data model for lumadisplay.
// Everything that is persisted is plain JSON (no GPU objects, no class instances).

export type EffectType = 'proceduralField' | 'particleField' | 'wavePattern' | 'organicPattern'

export type BlendMode = 'normal' | 'add' | 'screen' | 'multiply'

export type Category = 'Flow' | 'Fluid' | 'Geometry' | 'Particles' | 'Organic' | 'Patterns' | 'Cosmic' | 'Light' | 'Fractal' | 'Worlds'

export type AspectRatio = 'viewport' | '16:9' | '1:1' | '9:16'

export type PreviewQuality = 'low' | 'balanced' | 'high'

/**
 * How live music drives the artwork.
 * - `zoom`: beats punch the whole frame in (camera zoom) while per-preset shape
 *   reactions stay gentle — clean on particles and fields alike.
 * - `shape`: full per-preset geometry/ripple/flash reactions (the classic look).
 * - `glow`: shape stays still; only bloom, brightness and colour respond.
 */
export type AudioReactionStyle = 'zoom' | 'shape' | 'glow'

export type ParamValue = number | boolean | string | string[]

export type ParamType = 'number' | 'boolean' | 'color' | 'select' | 'palette' | 'seed'

export interface ParamOption {
  label: string
  /** Select values are always strings. Shader-driven selects use numeric strings. */
  value: string
}

export interface ParamDescriptor {
  key: string
  label: string
  description?: string
  type: ParamType
  min?: number
  max?: number
  step?: number
  defaultValue: ParamValue
  options?: ParamOption[]
  group?: string
  unit?: string
  /** Constrained range used by randomize / variations. Defaults to [min, max]. */
  variant?: [number, number]
  /** Quantize randomized values to this step (optional). */
  variantStep?: number
  /** Probability weight for palette selection (higher = more common). */
  weight?: number
}

export interface PresetDefinition {
  id: string
  name: string
  type: EffectType
  category: Category
  description: string
  /** Short line describing the visual system, shown in UI badges. */
  system: string
  defaultSeed: number
  defaultPaletteId: string
  durationSeconds: number
  /** Default parameters stored on layers (includes paletteId and palette). */
  params: ParamDescriptor[]
  /** Whether pointer interaction is meaningful for this preset. */
  interactive: boolean
}

export interface EffectLayer {
  id: string
  type: EffectType
  presetId: string
  name: string
  enabled: boolean
  opacity: number
  blendMode: BlendMode
  seed: number
  params: Record<string, ParamValue>
  lockedParams: string[]
}

export interface RenderSettings {
  backgroundColor: string
  intensity: number
  contrast: number
  saturation: number
  bloom: number
  bloomThreshold: number
  bloomRadius: number
  vignette: number
  grain: number
  zoom: number
  /** Automatic zoom breath depth (0 disables it): extra zoom at the top of each breath, relative to `zoom`. */
  breathZoom: number
  /** Target length in seconds of one zoom-in → hold → zoom-out → hold breath (snapped to whole breaths per loop). */
  breathCycle: number
  /** Hue drift per loop in full turns (0 keeps colours fixed, 1 is one full trip around the colour wheel per loop). */
  colorCycle: number
  warp: number
}

export interface CanvasSettings {
  aspectRatio: AspectRatio
  backgroundColor: string
}

export interface AnimationSettings {
  playing: boolean
  speed: number
  durationSeconds: number
  normalizedTime: number
  loop: boolean
}

export interface EffectRecipe {
  schemaVersion: 1
  title: string
  description?: string
  basePresetId?: string
  canvas: CanvasSettings
  render: RenderSettings
  layers: EffectLayer[]
  animation: AnimationSettings
}

export interface ArtSnapshot {
  id: string
  name: string
  createdAt: string
  recipe: EffectRecipe
  thumbnail?: string
}

export interface ArtProject {
  schemaVersion: 1
  id: string
  name: string
  createdAt: string
  updatedAt: string
  basePresetId: string
  recipe: EffectRecipe
  snapshots: ArtSnapshot[]
}

export const EFFECT_TYPES: EffectType[] = ['proceduralField', 'particleField', 'wavePattern', 'organicPattern']

export const EFFECT_TYPE_LABELS: Record<EffectType, string> = {
  proceduralField: 'Procedural field',
  particleField: 'Particle field',
  wavePattern: 'Wave / geometry',
  organicPattern: 'Organic cellular',
}

export const BLEND_MODES: BlendMode[] = ['normal', 'add', 'screen', 'multiply']

export const BLEND_MODE_LABELS: Record<BlendMode, string> = {
  normal: 'Normal',
  add: 'Add',
  screen: 'Screen',
  multiply: 'Multiply',
}

export const ASPECT_RATIOS: AspectRatio[] = ['viewport', '16:9', '1:1', '9:16']

export const ASPECT_RATIO_LABELS: Record<AspectRatio, string> = {
  viewport: 'Viewport',
  '16:9': '16:9 Landscape',
  '1:1': '1:1 Square',
  '9:16': '9:16 Portrait',
}

export const DEFAULT_RENDER_SETTINGS: RenderSettings = {
  backgroundColor: '#05060D',
  intensity: 1.0,
  contrast: 1.06,
  saturation: 1.06,
  bloom: 0.36,
  bloomThreshold: 0.52,
  bloomRadius: 0.62,
  vignette: 0.28,
  grain: 0.035,
  zoom: 1.0,
  breathZoom: 0,
  breathCycle: 6,
  colorCycle: 0,
  warp: 0.0,
}

export const DEFAULT_ANIMATION: AnimationSettings = {
  playing: true,
  speed: 1,
  durationSeconds: 12,
  normalizedTime: 0,
  loop: true,
}

export const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4]
export const DURATION_OPTIONS = [6, 8, 12, 16, 24, 30]
export const MAX_LAYERS = 8
export const MAX_SEED = 999_999
export const SCHEMA_VERSION = 1 as const
