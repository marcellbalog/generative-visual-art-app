import type { EffectType, ParamDescriptor, ParamOption, PresetDefinition } from '../types'
import { getPaletteColors, paletteOptions } from './palettes'
import { CHROMATIC_CURRENT_SHADER } from './glsl/chromaticCurrent'
import { LIQUID_SILK_SHADER } from './glsl/liquidSilk'
import { NEBULA_BLOOM_SHADER } from './glsl/nebulaBloom'
import { AURORA_VEIL_SHADER } from './glsl/auroraVeil'
import { TIDAL_INTERFERENCE_SHADER } from './glsl/tidalInterference'
import { KALEIDO_BLOOM_SHADER } from './glsl/kaleidoBloom'
import { TOPOGRAPHIC_REVERIE_SHADER } from './glsl/topographicReverie'
import { ORGANIC_CELLS_SHADER } from './glsl/organicCells'

export interface EffectFamilyInfo {
  type: EffectType
  label: string
  shortLabel: string
  description: string
}

export const EFFECT_FAMILIES: EffectFamilyInfo[] = [
  {
    type: 'proceduralField',
    label: 'Procedural Field',
    shortLabel: 'Field',
    description: 'Fragment-shader fields: domain warping, layered noise, flow ribbons and liquid lighting.',
  },
  {
    type: 'particleField',
    label: 'Particle Field',
    shortLabel: 'Particles',
    description: 'GPU particle ribbons integrating a deterministic vector field with trails and pointer gravity.',
  },
  {
    type: 'wavePattern',
    label: 'Wave / Geometry',
    shortLabel: 'Wave',
    description: 'Interference fields, dihedral polar geometry and contour-line terrain.',
  },
  {
    type: 'organicPattern',
    label: 'Organic Cellular',
    shortLabel: 'Organic',
    description: 'Cellular Voronoi membrane fields with pulsing nuclei and fine tissue networks.',
  },
]

interface NumOpts {
  step?: number
  group?: string
  description?: string
  unit?: string
  variant?: [number, number]
  variantStep?: number
}

function num(
  key: string,
  label: string,
  min: number,
  max: number,
  def: number,
  opts: NumOpts = {},
): ParamDescriptor {
  return {
    key,
    label,
    type: 'number',
    min,
    max,
    step: opts.step ?? 0.01,
    defaultValue: def,
    group: opts.group ?? 'Parameters',
    description: opts.description,
    unit: opts.unit,
    variant: opts.variant,
    variantStep: opts.variantStep,
  }
}

function sel(
  key: string,
  label: string,
  def: string,
  options: [string, string][],
  group: string,
  description?: string,
): ParamDescriptor {
  const opts: ParamOption[] = options.map(([value, labelText]) => ({ value, label: labelText }))
  return { key, label, type: 'select', defaultValue: def, options: opts, group, description }
}

function colorParams(defaultPaletteId: string): ParamDescriptor[] {
  return [
    {
      key: 'paletteId',
      label: 'Palette',
      type: 'select',
      defaultValue: defaultPaletteId,
      options: paletteOptions(),
      group: 'Colour',
      description: 'Curated colour ramp. Choosing one replaces the custom stops below.',
    },
    {
      key: 'palette',
      label: 'Colour stops',
      type: 'palette',
      defaultValue: getPaletteColors(defaultPaletteId),
      group: 'Colour',
      description: 'Two to five colour stops ordered from deep shadow to bright highlight.',
    },
  ]
}

export const PRESETS: PresetDefinition[] = [
  {
    id: 'chromaticCurrent',
    name: 'Chromatic Current',
    type: 'proceduralField',
    category: 'Flow',
    system: 'Stream-function ribbons',
    description: 'Luminous ribbons carried by a layered, domain-warped flow field in indigo, violet and cyan.',
    defaultSeed: 48213,
    defaultPaletteId: 'violet-tide',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('scale', 'Field scale', 0.5, 2.2, 1.0, { group: 'Flow', variant: [0.78, 1.4], description: 'Zooms the flow field in or out.' }),
      num('flow', 'Flow strength', 0, 2, 1.0, { group: 'Flow', variant: [0.6, 1.5], description: 'How strongly the stream function bends the ribbons.' }),
      num('distortion', 'Distortion', 0, 1, 0.42, { group: 'Flow', variant: [0.2, 0.75], description: 'Amount of multi-scale domain warping.' }),
      num('ribbons', 'Ribbon bands', 3, 12, 5, { step: 1, group: 'Structure', variant: [4, 8], variantStep: 1, description: 'Number of iso-line ribbons across the stream function.' }),
      num('thickness', 'Ribbon width', 0.05, 0.24, 0.13, { step: 0.005, group: 'Structure', variant: [0.085, 0.175], variantStep: 0.005, description: 'Thickness of each luminous ribbon.' }),
      num('glow', 'Ribbon glow', 0, 2, 1.0, { group: 'Light', variant: [0.6, 1.5], description: 'Strength of the halo around the ribbons.' }),
      num('fineDetail', 'Silk threads', 0, 1, 0.5, { group: 'Light', variant: [0.15, 0.85], description: 'Density of secondary threads and drifting dust.' }),
      ...colorParams('violet-tide'),
    ],
  },
  {
    id: 'liquidSilk',
    name: 'Liquid Silk',
    type: 'proceduralField',
    category: 'Fluid',
    system: 'Shaded height-field folds',
    description: 'Glossy, folded liquid with multi-scale domain warping and sculpted specular highlights.',
    defaultSeed: 7391,
    defaultPaletteId: 'solar-silk',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('scale', 'Fold scale', 0.6, 2, 1.0, { group: 'Surface', variant: [0.75, 1.45] }),
      num('distortion', 'Fold complexity', 0.2, 1.6, 0.65, { group: 'Surface', variant: [0.4, 1.05], description: 'Strength of the domain-warped turbulence in the height field.' }),
      num('folds', 'Fold frequency', 0.4, 2.2, 0.8, { group: 'Surface', variant: [0.55, 1.3] }),
      num('depth', 'Fold depth', 0.3, 1.3, 0.64, { group: 'Surface', variant: [0.45, 0.95] }),
      num('gloss', 'Gloss', 0.3, 1.8, 1.0, { group: 'Light', variant: [0.65, 1.45], description: 'Sharpness and intensity of the specular highlights.' }),
      num('chroma', 'Iridescent sheen', 0, 1, 0.65, { group: 'Light', variant: [0.2, 0.95], description: 'Coloured sheen picked from the bright palette stops.' }),
      ...colorParams('solar-silk'),
    ],
  },
  {
    id: 'nebulaBloom',
    name: 'Nebula Bloom',
    type: 'proceduralField',
    category: 'Flow',
    system: 'Layered volumetric clouds',
    description: 'Billowing clouds spiral around a luminous core, carved by dust lanes and fine star fields.',
    defaultSeed: 51847,
    defaultPaletteId: 'nebula-rose',
    durationSeconds: 16,
    interactive: true,
    params: [
      num('scale', 'Cloud scale', 0.6, 1.8, 1.0, { group: 'Cloud', variant: [0.75, 1.35] }),
      num('distortion', 'Cloud turbulence', 0.2, 1.6, 0.9, { group: 'Cloud', variant: [0.55, 1.3] }),
      num('clouds', 'Cloud density', 0.4, 1.6, 1.0, { group: 'Cloud', variant: [0.7, 1.35] }),
      num('swirl', 'Spiral swirl', 0, 2.5, 0.9, { group: 'Cloud', variant: [0.3, 1.8] }),
      num('coreSize', 'Core size', 0.4, 1.8, 1.0, { group: 'Core', variant: [0.65, 1.45] }),
      num('coreX', 'Core X', 0.2, 0.8, 0.48, { group: 'Core', variant: [0.35, 0.65] }),
      num('coreY', 'Core Y', 0.2, 0.8, 0.57, { group: 'Core', variant: [0.4, 0.68] }),
      num('stars', 'Star field', 0, 1, 0.65, { group: 'Details', variant: [0.25, 1.0] }),
      ...colorParams('nebula-rose'),
    ],
  },
  {
    id: 'auroraVeil',
    name: 'Aurora Veil',
    type: 'proceduralField',
    category: 'Flow',
    system: 'Vertical light curtains',
    description: 'Vertical aurora curtains with a crisp glowing hem shimmer above a layered mountain horizon.',
    defaultSeed: 29103,
    defaultPaletteId: 'aurora-jade',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('wave', 'Wave sweep', 0.2, 1.6, 0.9, { group: 'Curtain', variant: [0.5, 1.3] }),
      num('curtain', 'Curtain height', 0.4, 1.6, 1.0, { group: 'Curtain', variant: [0.65, 1.4] }),
      num('rays', 'Ray intensity', 0.3, 1.6, 1.0, { group: 'Curtain', variant: [0.6, 1.4] }),
      num('distortion', 'Air distortion', 0, 1, 0.45, { group: 'Curtain', variant: [0.15, 0.85] }),
      num('stars', 'Star field', 0, 1, 0.7, { group: 'Details', variant: [0.3, 1.0] }),
      ...colorParams('aurora-jade'),
    ],
  },
  {
    id: 'tidalInterference',
    name: 'Tidal Interference',
    type: 'wavePattern',
    category: 'Patterns',
    system: 'Coherent wave interference',
    description: 'Symmetric wave sources interfere into crisp caustic filaments and glassy interference cells.',
    defaultSeed: 36217,
    defaultPaletteId: 'caustic-ice',
    durationSeconds: 12,
    interactive: true,
    params: [
      num('sources', 'Wave sources', 3, 9, 6, { step: 1, group: 'Geometry', variant: [4, 8], variantStep: 1 }),
      num('radius', 'Source radius', 0.2, 0.8, 0.5, { group: 'Geometry', variant: [0.32, 0.68] }),
      num('frequency', 'Wave frequency', 4, 18, 10.5, { step: 0.1, group: 'Waves', variant: [7, 14], variantStep: 0.1 }),
      num('centerMix', 'Central wave', 0, 1, 0.4, { group: 'Waves', variant: [0.15, 0.75] }),
      num('lines', 'Contour bands', 4, 24, 9, { step: 1, group: 'Filaments', variant: [6, 14], variantStep: 1 }),
      num('sharpness', 'Filament sharpness', 0.3, 2, 1.0, { group: 'Filaments', variant: [0.6, 1.45] }),
      num('warp', 'Radial warp', 0, 1, 0.25, { group: 'Filaments', variant: [0.05, 0.6] }),
      ...colorParams('caustic-ice'),
    ],
  },
  {
    id: 'kaleidoBloom',
    name: 'Kaleido Bloom',
    type: 'wavePattern',
    category: 'Geometry',
    system: 'Dihedral polar mandala',
    description: 'A mirrored mandala of petal curves, beaded rings and radial spires that breathes and rotates.',
    defaultSeed: 18643,
    defaultPaletteId: 'theatre-plum',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('scale', 'Mandala scale', 0.6, 1.9, 1.0, { group: 'Geometry', variant: [0.8, 1.35] }),
      num('symmetry', 'Symmetry', 4, 16, 8, { step: 1, group: 'Geometry', variant: [5, 12], variantStep: 1, description: 'Number of mirrored facets around the centre.' }),
      num('angularOffset', 'Angular offset', 0, 1, 0, { group: 'Geometry', unit: 'turns' }),
      sel('spin', 'Spin per loop', '1', [['-1', 'Counter-clockwise'], ['0', 'Still'], ['1', 'Clockwise']], 'Geometry'),
      num('petals', 'Petal depth', 0.3, 1.2, 0.75, { group: 'Form', variant: [0.45, 1.0] }),
      num('rings', 'Beaded rings', 2, 9, 5, { step: 1, group: 'Form', variant: [3, 8], variantStep: 1 }),
      num('distortion', 'Facet distortion', 0, 1.5, 0.3, { group: 'Form', variant: [0.1, 0.7] }),
      sel('colorCycle', 'Colour cycles', '1', [['0', 'Static'], ['1', '1 cycle'], ['2', '2 cycles'], ['3', '3 cycles']], 'Colour'),
      num('glow', 'Line glow', 0.5, 2, 1.0, { group: 'Colour', variant: [0.7, 1.5] }),
      ...colorParams('theatre-plum'),
    ],
  },
  {
    id: 'topographicReverie',
    name: 'Topographic Reverie',
    type: 'wavePattern',
    category: 'Patterns',
    system: 'Contour-line terrain',
    description: 'Glowing contour lines, index bands and hillshade relief drift across an imaginary mountain range.',
    defaultSeed: 64029,
    defaultPaletteId: 'midnight-gold',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('density', 'Contour lines', 8, 40, 22, { step: 1, group: 'Terrain', variant: [14, 32], variantStep: 1 }),
      num('smoothness', 'Terrain smoothness', 0, 1, 0.6, { group: 'Terrain', variant: [0.3, 0.9] }),
      num('scale', 'Terrain scale', 0.6, 2, 1.05, { group: 'Terrain', variant: [0.8, 1.5] }),
      num('distortion', 'Terrain warp', 0.1, 1.4, 0.7, { group: 'Terrain', variant: [0.35, 1.1] }),
      num('mountains', 'Peak emphasis', 0.3, 1.5, 0.85, { group: 'Terrain', variant: [0.5, 1.25] }),
      num('lineWidth', 'Line weight', 0.25, 1.5, 0.65, { group: 'Lines', variant: [0.4, 1.05] }),
      sel('drift', 'Contour drift', '1', [['0', 'Still contours'], ['1', 'Glacial'], ['2', 'Flowing']], 'Lines', 'Contours march up-slope over each loop.'),
      ...colorParams('midnight-gold'),
    ],
  },
  {
    id: 'particleConstellation',
    name: 'Particle Constellation',
    type: 'particleField',
    category: 'Particles',
    system: 'GPU particle ribbon flow',
    description: 'Hundreds of glowing particles ride a swirling vector field, leaving silky trails around a spiral constellation.',
    defaultSeed: 90377,
    defaultPaletteId: 'electric-dawn',
    durationSeconds: 16,
    interactive: true,
    params: [
      num('trail', 'Trail length', 0.1, 1, 0.6, { group: 'Motion', variant: [0.35, 0.9] }),
      num('flow', 'Orbital flow', 0, 2, 1.0, { group: 'Motion', variant: [0.55, 1.5] }),
      num('wobble', 'Turbulence', 0, 2, 0.75, { group: 'Motion', variant: [0.3, 1.25] }),
      num('structure', 'Constellation structure', 0, 1, 0.82, { group: 'Motion', variant: [0.3, 0.95], description: '0 scatters dust evenly; 1 gathers particles into spiral arms.' }),
      num('attract', 'Pointer gravity', -1, 1, 0.5, { variant: [-0.8, 0.9], group: 'Interaction', description: 'Positive pulls particles toward the pointer, negative pushes them away.' }),
      num('density', 'Particle density', 0.25, 1.0, 0.85, { group: 'Look', variant: [0.5, 1.0] }),
      num('size', 'Particle size', 0.4, 2.2, 1.0, { group: 'Look', variant: [0.7, 1.5] }),
      num('twinkle', 'Twinkle & flares', 0, 1, 0.6, { group: 'Look', variant: [0.2, 0.95] }),
      num('haze', 'Nebula haze', 0, 1, 0.6, { group: 'Look', variant: [0.25, 0.85] }),
      ...colorParams('electric-dawn'),
    ],
  },
  {
    id: 'organicCells',
    name: 'Organic Cells',
    type: 'organicPattern',
    category: 'Organic',
    system: 'Cellular Voronoi membranes',
    description: 'Glowing cell walls, pulsing nuclei and fine tissue networks form a living bioluminescent colony.',
    defaultSeed: 24681,
    defaultPaletteId: 'rose-quartz',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('scale', 'Cell scale', 0.6, 2, 1.0, { group: 'Cells', variant: [0.75, 1.45] }),
      num('distortion', 'Tissue warp', 0, 1.2, 0.55, { group: 'Cells', variant: [0.2, 0.9] }),
      num('veinSharp', 'Membrane sharpness', 0.4, 2, 1.0, { group: 'Cells', variant: [0.6, 1.45] }),
      num('motility', 'Cell motility', 0, 1, 0.55, { group: 'Cells', variant: [0.2, 0.9], description: 'How much the cell centres drift and pulse.' }),
      num('nucleus', 'Nucleus size', 0.3, 1.6, 0.9, { group: 'Detail', variant: [0.55, 1.3] }),
      num('micro', 'Fine network', 0, 1, 0.55, { group: 'Detail', variant: [0.25, 0.9] }),
      num('glow', 'Bioluminescence', 0.5, 2, 1.0, { group: 'Detail', variant: [0.7, 1.5] }),
      ...colorParams('rose-quartz'),
    ],
  },
]

const PRESET_MAP: Record<string, PresetDefinition> = Object.fromEntries(PRESETS.map((p) => [p.id, p]))

export const DEFAULT_PRESET_ID = 'chromaticCurrent'

export function getPreset(id: string): PresetDefinition | undefined {
  return PRESET_MAP[id]
}

export function requirePreset(id: string): PresetDefinition {
  const p = PRESET_MAP[id]
  if (!p) throw new Error(`Unknown preset: ${id}`)
  return p
}

export function getPresetsByType(type: EffectType): PresetDefinition[] {
  return PRESETS.filter((p) => p.type === type)
}

export function getPresetsByCategory(category: string): PresetDefinition[] {
  if (category === 'All') return PRESETS
  return PRESETS.filter((p) => p.category === category)
}

export const PRESET_CATEGORIES = ['All', 'Flow', 'Fluid', 'Geometry', 'Particles', 'Organic', 'Patterns'] as const

export function getPresetShader(presetId: string): string {
  switch (presetId) {
    case 'chromaticCurrent':
      return CHROMATIC_CURRENT_SHADER
    case 'liquidSilk':
      return LIQUID_SILK_SHADER
    case 'nebulaBloom':
      return NEBULA_BLOOM_SHADER
    case 'auroraVeil':
      return AURORA_VEIL_SHADER
    case 'tidalInterference':
      return TIDAL_INTERFERENCE_SHADER
    case 'kaleidoBloom':
      return KALEIDO_BLOOM_SHADER
    case 'topographicReverie':
      return TOPOGRAPHIC_REVERIE_SHADER
    case 'organicCells':
      return ORGANIC_CELLS_SHADER
    default:
      throw new Error(`Unknown shader preset: ${presetId}`)
  }
}

export function getDefaultPaletteId(presetId: string): string {
  return getPreset(presetId)?.defaultPaletteId ?? 'violet-tide'
}

/** Parameter descriptor lookup for a layer's preset. */
export function getParamDescriptor(presetId: string, key: string): ParamDescriptor | undefined {
  return getPreset(presetId)?.params.find((p) => p.key === key)
}
