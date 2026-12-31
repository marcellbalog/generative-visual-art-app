import { DEFAULT_RENDER_SETTINGS, type RenderSettings } from '../types'
import { clamp } from '../utils/rng'

export interface RenderControlDescriptor {
  key: Exclude<keyof RenderSettings, 'backgroundColor'> | 'backgroundColor'
  label: string
  type: 'number' | 'color'
  min?: number
  max?: number
  step?: number
  defaultValue: number | string
  description?: string
  unit?: string
}

export const RENDER_CONTROLS: RenderControlDescriptor[] = [
  {
    key: 'intensity',
    label: 'Intensity',
    type: 'number',
    min: 0.4,
    max: 2,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.intensity,
    description: 'Overall exposure of the final composition.',
  },
  {
    key: 'contrast',
    label: 'Contrast',
    type: 'number',
    min: 0.5,
    max: 1.8,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.contrast,
    description: 'Tonal contrast applied after compositing.',
  },
  {
    key: 'saturation',
    label: 'Saturation',
    type: 'number',
    min: 0,
    max: 2,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.saturation,
    description: 'Colour intensity of the final image.',
  },
  {
    key: 'bloom',
    label: 'Bloom',
    type: 'number',
    min: 0,
    max: 1.2,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.bloom,
    description: 'Restrained glow added to bright highlights. Set to 0 to disable post-processing.', unit: '',
  },
  {
    key: 'bloomThreshold',
    label: 'Bloom threshold',
    type: 'number',
    min: 0.1,
    max: 1,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.bloomThreshold,
    description: 'Brightness above which pixels start to bloom.',
  },
  {
    key: 'bloomRadius',
    label: 'Bloom radius',
    type: 'number',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.bloomRadius,
    description: 'Softness and spread of the bloom.',
  },
  {
    key: 'vignette',
    label: 'Vignette',
    type: 'number',
    min: 0,
    max: 0.9,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.vignette,
    description: 'Darkening toward the frame edges.',
  },
  {
    key: 'grain',
    label: 'Film grain',
    type: 'number',
    min: 0,
    max: 0.2,
    step: 0.005,
    defaultValue: DEFAULT_RENDER_SETTINGS.grain,
    description: 'Fine dithering grain that also prevents banding in gradients.',
  },
  {
    key: 'zoom',
    label: 'Zoom',
    type: 'number',
    min: 0.6,
    max: 1.8,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.zoom,
    description: 'Base framing zoom applied to every layer.',
  },
  {
    key: 'breathZoom',
    label: 'Breathing zoom',
    type: 'number',
    min: 0,
    max: 0.5,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.breathZoom,
    description:
      'Automatically pushes in, holds, pulls back out and holds again. The value is how much extra zoom the top of each breath adds (0 turns it off).',
  },
  {
    key: 'breathCycle',
    label: 'Breath cycle',
    type: 'number',
    min: 2,
    max: 30,
    step: 0.5,
    defaultValue: DEFAULT_RENDER_SETTINGS.breathCycle,
    unit: 's',
    description:
      'Roughly how long one breath takes (zoom in → hold → zoom out → hold). Snapped to whole breaths per loop so the motion stays seamless.',
  },
  {
    key: 'colorCycle',
    label: 'Colour cycle',
    type: 'number',
    min: 0,
    max: 1,
    step: 0.05,
    defaultValue: DEFAULT_RENDER_SETTINGS.colorCycle,
    unit: 'turns',
    description:
      'Slowly rotates every hue in the frame over time. 1 makes one full trip around the colour wheel per loop; 0 keeps colours fixed.',
  },
  {
    key: 'warp',
    label: 'Global warp',
    type: 'number',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: DEFAULT_RENDER_SETTINGS.warp,
    description: 'A gentle liquid warp applied across the whole composition.',
  },
  {
    key: 'backgroundColor',
    label: 'Backdrop colour',
    type: 'color',
    defaultValue: DEFAULT_RENDER_SETTINGS.backgroundColor,
    description: 'Deep background colour behind transparent layers.',
  },
]

export const RENDER_RANGES: Record<string, [number, number]> = Object.fromEntries(
  RENDER_CONTROLS.filter((c) => c.type === 'number').map((c) => [c.key, [c.min as number, c.max as number]]),
)

export function clampRenderValue(key: string, value: number): number {
  const range = RENDER_RANGES[key]
  if (!range) return value
  return clamp(value, range[0], range[1])
}
