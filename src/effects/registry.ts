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
import { GARGANTUA_SHADER } from './glsl/gargantua'
import { VOLTAIC_TEMPEST_SHADER } from './glsl/voltaicTempest'
import { PRISM_CATHEDRAL_SHADER } from './glsl/prismCathedral'
import { HYPERSPACE_SHADER } from './glsl/hyperspace'
import { INFINITE_BLOOM_SHADER } from './glsl/infiniteBloom'
import { FIREWORK_FINALE_SHADER } from './glsl/fireworkFinale'
import { SUNFORGE_SHADER } from './glsl/sunforge'
import { NEON_RAIN_SHADER } from './glsl/neonRain'
import { ABYSSAL_DRIFT_SHADER } from './glsl/abyssalDrift'
import { CLOCKWORK_COSMOS_SHADER } from './glsl/clockworkCosmos'
import { AETHERIUM_SHADER } from './glsl/aetherium'
import { INFINITE_DESCENT_SHADER } from './glsl/infiniteDescent'
import { STORM_CHASER_SHADER } from './glsl/stormChaser'
import { MURMURATION_SHADER } from './glsl/murmuration'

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
  {
    id: 'gargantua',
    name: 'Gargantua',
    type: 'proceduralField',
    category: 'Cosmic',
    system: 'Relativistic accretion disk',
    description: 'A supermassive black hole: an incandescent accretion disk wraps a pitch-black horizon, its far side lensed into a blazing halo around a razor-thin photon ring while swallowed starlight swirls past.',
    defaultSeed: 73129,
    defaultPaletteId: 'gargantua',
    durationSeconds: 16,
    interactive: true,
    params: [
      num('horizon', 'Horizon size', 0.12, 0.36, 0.22, { step: 0.005, group: 'Singularity', variant: [0.17, 0.29], variantStep: 0.005, description: 'Shadow radius of the black hole.' }),
      num('tilt', 'Disk tilt', 0.07, 0.5, 0.19, { step: 0.005, group: 'Disk', variant: [0.11, 0.3], variantStep: 0.005, description: 'How openly the accretion disk is inclined toward the camera.' }),
      sel('spin', 'Disk rotation', '1', [['0', 'Still'], ['1', 'Orbiting'], ['2', 'Whirling']], 'Disk', 'Whole turns of the disk per animation loop.'),
      num('turbulence', 'Plasma turbulence', 0.3, 1.8, 1.0, { group: 'Disk', variant: [0.6, 1.4], description: 'Detail and contrast of the turbulent filaments in the disk.' }),
      num('beaming', 'Doppler beaming', 0, 1, 0.68, { group: 'Light', variant: [0.35, 1.0], description: 'Brightness and colour asymmetry between the approaching and receding sides.' }),
      num('lensing', 'Gravitational lensing', 0, 1.4, 1.0, { group: 'Light', variant: [0.65, 1.3], description: 'How strongly the hole bends and drags the background sky.' }),
      num('ring', 'Photon ring', 0, 2, 1.0, { group: 'Light', variant: [0.6, 1.5], description: 'Intensity of the razor-thin photon ring around the shadow.' }),
      num('jet', 'Polar jets', 0, 1, 0.45, { group: 'Light', variant: [0.1, 0.9], description: 'Relativistic plasma jets fired along the rotation axis.' }),
      num('stars', 'Lensed starfield', 0, 1, 0.7, { group: 'Details', variant: [0.35, 1.0], description: 'Density of the background stars smeared into Einstein arcs.' }),
      ...colorParams('gargantua'),
    ],
  },
  {
    id: 'voltaicTempest',
    name: 'Voltaic Tempest',
    type: 'proceduralField',
    category: 'Light',
    system: 'Volumetric plasma discharges',
    description: 'A blinding plasma core spits forking electric tendrils across lightning-lit storm clouds, crackling with fork arcs, static sparks and a thrumming corona.',
    defaultSeed: 59417,
    defaultPaletteId: 'spectral-glass',
    durationSeconds: 12,
    interactive: true,
    params: [
      num('arcs', 'Arc filaments', 4, 9, 7, { step: 1, group: 'Discharge', variant: [5, 9], variantStep: 1, description: 'Number of main plasma tendrils radiating from the core.' }),
      num('reach', 'Tendril reach', 0.6, 1.5, 1.0, { group: 'Discharge', variant: [0.8, 1.3], description: 'How far the tendrils stretch across the storm.' }),
      num('turbulence', 'Electric turbulence', 0.3, 1.8, 1.0, { group: 'Discharge', variant: [0.6, 1.4], description: 'How wildly the discharges snake and the clouds churn.' }),
      num('crackle', 'Fork crackle', 0, 1, 0.65, { group: 'Discharge', variant: [0.25, 1.0], description: 'Strength of the thinner forked branches that peel off each tendril.' }),
      num('core', 'Plasma core', 0.4, 1.8, 1.0, { group: 'Core', variant: [0.7, 1.4], description: 'Size of the central plasma orb and its corona.' }),
      num('glow', 'Plasma glow', 0.4, 2, 1.0, { group: 'Light', variant: [0.65, 1.5], description: 'Intensity of the electric halos around arcs and core.' }),
      num('clouds', 'Storm clouds', 0, 1, 0.6, { group: 'Atmosphere', variant: [0.25, 0.95], description: 'Visibility of the swirling storm-cloud banks.' }),
      ...colorParams('spectral-glass'),
    ],
  },
  {
    id: 'prismCathedral',
    name: 'Prism Cathedral',
    type: 'proceduralField',
    category: 'Light',
    system: 'Faceted prismatic glass',
    description: 'A shattered nave of dichroic glass where every facet breaks light into a travelling spectrum, stitched together by luminous seams, diamond glints and god rays pouring from a central starburst.',
    defaultSeed: 84517,
    defaultPaletteId: 'prism-noir',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('scale', 'Shard scale', 0.5, 1.9, 1.0, { group: 'Glass', variant: [0.75, 1.4], description: 'Density of the stained-glass shards.' }),
      sel('flow', 'Colour flow', '1', [['0', 'Still'], ['1', 'Flowing'], ['2', 'Surging']], 'Glass', 'How many spectral cycles sweep through the glass per loop.'),
      num('seams', 'Luminous seams', 0.2, 1.6, 1.0, { group: 'Glass', variant: [0.6, 1.4], description: 'Brightness of the glowing leading between shards.' }),
      num('rays', 'God rays', 0, 1.5, 0.9, { group: 'Light', variant: [0.5, 1.3], description: 'Strength of the volumetric light beams from the rose window.' }),
      num('glow', 'Starburst', 0, 2, 1.0, { group: 'Light', variant: [0.65, 1.5], description: 'Intensity of the central light and its diffraction spikes.' }),
      num('sparkle', 'Glints & sparkle', 0, 1, 0.65, { group: 'Light', variant: [0.3, 1.0], description: 'Twinkling diamond glints on the shards.' }),
      ...colorParams('prism-noir'),
    ],
  },
  {
    id: 'hyperspace',
    name: 'Hyperspace',
    type: 'proceduralField',
    category: 'Cosmic',
    system: 'Warp-gate vortex tunnel',
    description: 'A plunging warp tunnel: segmented light gates and comet-like star streaks rush past plasma walls toward a blazing vanishing point. Move the pointer to steer the tunnel.',
    defaultSeed: 46701,
    defaultPaletteId: 'electric-dawn',
    durationSeconds: 12,
    interactive: true,
    params: [
      sel('speed', 'Warp speed', '2', [['1', 'Drift'], ['2', 'Cruise'], ['3', 'Surge'], ['4', 'Overdrive']], 'Motion', 'How many gates rush past per animation loop.'),
      num('gates', 'Gate density', 0.6, 1.8, 1.0, { group: 'Tunnel', variant: [0.75, 1.4], description: 'Number of concentric warp gates along the tunnel.' }),
      sel('sym', 'Gate geometry', '6', [['0', 'Rings'], ['4', 'Squares'], ['6', 'Hexagons'], ['8', 'Octagons']], 'Tunnel', 'Cross-section shape of the rushing gates.'),
      num('twist', 'Tunnel twist', 0, 2.5, 1.0, { group: 'Tunnel', variant: [0.3, 2.0], description: 'How strongly the walls and star streaks spiral down the tunnel.' }),
      num('walls', 'Energy walls', 0, 1.5, 0.9, { group: 'Energy', variant: [0.5, 1.3], description: 'Brightness of the plasma streaming along the tunnel walls.' }),
      num('beam', 'Gate glow', 0.4, 2, 1.0, { group: 'Energy', variant: [0.65, 1.5], description: 'Intensity of the segmented warp-gate rings.' }),
      num('streaks', 'Star streaks', 0, 1.2, 0.8, { group: 'Energy', variant: [0.4, 1.1], description: 'Density and brightness of the streaking stars.' }),
      num('core', 'Core blaze', 0.4, 1.8, 1.0, { group: 'Energy', variant: [0.7, 1.5], description: 'Size and intensity of the blazing vanishing point.' }),
      ...colorParams('electric-dawn'),
    ],
  },
  {
    id: 'infiniteBloom',
    name: 'Infinite Bloom',
    type: 'proceduralField',
    category: 'Fractal',
    system: '4D quaternion Julia slice',
    description: 'A living slice through a four-dimensional quaternion Julia set: the plane tumbles through 4D space so the fractal continuously folds and re-forms, glowing with escape contours and orbit-trap lacework.',
    defaultSeed: 31007,
    defaultPaletteId: 'quasar-jade',
    durationSeconds: 16,
    interactive: true,
    params: [
      num('zoom', 'Zoom', 0.6, 1.9, 1.0, { group: 'Fractal', variant: [0.8, 1.5], description: 'Magnification into the quaternion set.' }),
      sel('tumble', '4D tumble', '2', [['1', 'Drift'], ['2', 'Spin'], ['3', 'Tumble']], 'Fractal', 'How fast the slice plane rotates through the fourth dimension.'),
      sel('flow', 'Colour flow', '1', [['0', 'Still'], ['1', 'Flowing'], ['2', 'Surging']], 'Fractal', 'How many colour cycles sweep through the contours per loop.'),
      num('detail', 'Filigree detail', 0, 1, 0.75, { group: 'Light', variant: [0.45, 1.0], description: 'Strength of the glowing orbit-trap lacework.' }),
      num('bands', 'Contour bands', 0.3, 2, 1.0, { group: 'Light', variant: [0.6, 1.5], description: 'Frequency of the escape-time contour banding.' }),
      ...colorParams('quasar-jade'),
    ],
  },
  {
    id: 'fireworkFinale',
    name: 'Firework Finale',
    type: 'proceduralField',
    category: 'Light',
    system: 'Pyrotechnic shells & water reflections',
    description: 'A night fireworks finale over a rippling bay: rockets climb above a city skyline and burst into peonies, rings, drooping willows and crossettes that crackle, drift and shimmer in the water. Click anywhere to launch your own.',
    defaultSeed: 60271,
    defaultPaletteId: 'festival',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('shells', 'Shells per loop', 3, 7, 5, { step: 1, group: 'Show', variant: [4, 7], variantStep: 1, description: 'How many rockets are launched across one animation loop.' }),
      num('size', 'Burst size', 0.6, 1.5, 1.0, { group: 'Show', variant: [0.8, 1.3], description: 'Radius of every firework shell.' }),
      num('gravity', 'Gravity droop', 0.4, 1.8, 1.0, { group: 'Sparks', variant: [0.7, 1.4], description: 'How strongly spent sparks droop toward the horizon.' }),
      num('trails', 'Spark trails', 0.4, 1.6, 1.0, { group: 'Sparks', variant: [0.7, 1.4], description: 'Length of the glowing trails behind each spark.' }),
      num('crackle', 'Crackle & glitter', 0, 1, 0.65, { group: 'Sparks', variant: [0.3, 1.0], description: 'Late-life twinkling and popping of the sparks.' }),
      num('rockets', 'Launch rockets', 0, 1, 0.85, { group: 'Show', variant: [0.4, 1.0], description: 'Brightness of the rising rocket trails.' }),
      num('skyline', 'City skyline', 0, 1, 0.85, { group: 'Scene', variant: [0.4, 1.0], description: 'Dark city silhouette and lit windows on the horizon.' }),
      num('water', 'Water reflection', 0, 1, 0.85, { group: 'Scene', variant: [0.5, 1.0], description: 'Strength and rippling of the bay reflections.' }),
      ...colorParams('festival'),
    ],
  },
  {
    id: 'sunforge',
    name: 'Sunforge',
    type: 'proceduralField',
    category: 'Cosmic',
    system: 'Convective star & magnetic prominence arches',
    description: 'A star seen up close: boiling convection granules and dark sunspots churn across the photosphere, colossal magnetic prominence arches leap off the limb, and the corona streams into deep space. Click to send a shockwave through the corona.',
    defaultSeed: 81523,
    defaultPaletteId: 'solar-forge',
    durationSeconds: 16,
    interactive: true,
    params: [
      num('size', 'Star size', 0.7, 1.15, 1.0, { group: 'Star', variant: [0.88, 1.08], description: 'How much of the frame the star fills.' }),
      num('surface', 'Convection detail', 0.2, 1.6, 1.0, { group: 'Surface', variant: [0.65, 1.35], description: 'Turbulence and fine granulation of the boiling plasma surface.' }),
      num('spots', 'Sunspots', 0, 1.3, 0.85, { group: 'Surface', variant: [0.35, 1.15], description: 'Coverage of the cool dark sunspot groups.' }),
      num('activity', 'Magnetic activity', 0.3, 1.6, 1.0, { group: 'Surface', variant: [0.65, 1.4], description: 'Strength of active regions, filaments and faculae across the surface.' }),
      num('loops', 'Prominence arches', 2, 6, 4, { step: 1, group: 'Prominences', variant: [3, 6], variantStep: 1, description: 'Number of magnetic plasma arches leaping above the limb.' }),
      num('corona', 'Corona streamers', 0.3, 1.8, 1.0, { group: 'Corona', variant: [0.6, 1.45], description: 'Brightness and reach of the wispy corona streaming into space.' }),
      num('flare', 'Lens flare', 0.3, 1.8, 1.0, { group: 'Corona', variant: [0.55, 1.45], description: 'Intensity of the diffraction spikes and anamorphic lens flare.' }),
      sel('spin', 'Rotation', '1', [['0', 'Still'], ['1', 'Turning'], ['2', 'Rapid']], 'Star', 'Whole turns of the star per animation loop.'),
      ...colorParams('solar-forge'),
    ],
  },
  {
    id: 'neonRain',
    name: 'Neon Rain',
    type: 'proceduralField',
    category: 'Worlds',
    system: 'One-point perspective cyberpunk avenue',
    description: 'A rain-slick avenue between canyon walls of lit towers and buzzing neon glyphs. Hover cars streak toward a neon eclipse while every sign and window shimmers in the puddles under falling rain. Click to ripple the wet street.',
    defaultSeed: 44719,
    defaultPaletteId: 'neon-monsoon',
    durationSeconds: 14,
    interactive: true,
    params: [
      sel('speed', 'Forward motion', '1', [['0', 'Hovering'], ['1', 'Cruising'], ['2', 'Racing'], ['3', 'Blitz']], 'Motion', 'Forward travel down the avenue. Each step advances one more full streetscape per loop, so the drive stays seamless.'),
      num('wet', 'Street wetness', 0, 1.4, 1.0, { group: 'Street', variant: [0.65, 1.3], description: 'Strength of the mirror-like wet reflections across the asphalt.' }),
      num('rain', 'Rainfall', 0, 1.5, 1.0, { group: 'Street', variant: [0.45, 1.35], description: 'Density and brightness of the falling rain streaks.' }),
      num('neon', 'Neon intensity', 0.4, 1.8, 1.0, { group: 'Neon', variant: [0.7, 1.5], description: 'Brightness of the shopfronts, signs and glowing awnings.' }),
      num('traffic', 'Hover traffic', 0, 4, 4, { step: 1, group: 'Sky', variant: [2, 4], variantStep: 1, description: 'Number of hover cars crossing the sky each loop.' }),
      num('fog', 'Street haze', 0.3, 1.6, 1.0, { group: 'Sky', variant: [0.6, 1.4], description: 'Depth of the glowing haze that swallows the far end of the avenue.' }),
      ...colorParams('neon-monsoon'),
    ],
  },
  {
    id: 'abyssalDrift',
    name: 'Abyssal Drift',
    type: 'proceduralField',
    category: 'Organic',
    system: 'Bioluminescent jellyfish shoal',
    description: 'A luminous jellyfish shoal drifts through a deep-sea cathedral of god rays and plankton. Translucent bells pulse, scalloped rims glow and ruffled oral arms and fine tentacles sway in the current. Click to send a pressure wave through the shoal.',
    defaultSeed: 57341,
    defaultPaletteId: 'abyssal-bloom',
    durationSeconds: 14,
    interactive: true,
    params: [
      num('jellies', 'Jellyfish', 2, 6, 5, { step: 1, group: 'Shoal', variant: [3, 6], variantStep: 1, description: 'How many jellyfish drift through the frame.' }),
      num('size', 'Bell size', 0.65, 1.35, 1.0, { group: 'Shoal', variant: [0.82, 1.2], description: 'Overall size of the jellyfish.' }),
      sel('pulse', 'Bell rhythm', '2', [['1', 'Slow'], ['2', 'Flowing'], ['3', 'Quickening']], 'Shoal', 'Pulses of every bell per animation loop.'),
      num('tentacles', 'Tentacle length', 0.5, 1.5, 1.0, { group: 'Bells', variant: [0.72, 1.32], description: 'Length of the trailing tentacles and frilly oral arms.' }),
      num('sway', 'Current sway', 0.3, 1.6, 1.0, { group: 'Bells', variant: [0.6, 1.4], description: 'How strongly the ocean current bends and drifts the shoal.' }),
      num('glow', 'Bioluminescence', 0.5, 1.7, 1.0, { group: 'Light', variant: [0.75, 1.45], description: 'Radiance of the bells, rims and tentacles.' }),
      num('shafts', 'God rays', 0, 1.5, 0.9, { group: 'Ocean', variant: [0.45, 1.3], description: 'Strength of the sunlight shafts and surface glow overhead.' }),
      num('plankton', 'Plankton drift', 0, 1.2, 0.7, { group: 'Ocean', variant: [0.35, 1.05], description: 'Density and sparkle of bioluminescent plankton and bokeh.' }),
      ...colorParams('abyssal-bloom'),
    ],
  },
  {
    id: 'clockworkCosmos',
    name: 'Clockwork Cosmos',
    type: 'proceduralField',
    category: 'Geometry',
    system: 'Brass orrery & meshing gear train',
    description: 'A magnificent brass orrery turning in the dark: skeletonised gears, bevels, rivets and jewel bearings mesh around a great sun gear while an engraved astrolabe ring, hour jewels and a golden rule circle behind them. Click to send a shockwave through the clockwork.',
    defaultSeed: 68311,
    defaultPaletteId: 'orrery-brass',
    durationSeconds: 16,
    interactive: true,
    params: [
      num('size', 'Mechanism scale', 0.72, 1.22, 1.0, { group: 'Mechanism', variant: [0.86, 1.14], description: 'Overall size of the gear train.' }),
      sel('spin', 'Spin speed', '2', [['0', 'Seized (still)'], ['1', 'Steady 1×'], ['2', 'Whirling 2×'], ['3', 'Frenzy 3×']], 'Mechanism', 'Whole turns of the sun gear (and astrolabe rule) per animation loop. All nine gears turn: the four satellites mesh at 1.5× in reverse, the two pinions at 2× in reverse, and the two side gears turn with the sun gear.'),
      num('polish', 'Brass polish', 0.3, 1.5, 1.0, { group: 'Metal', variant: [0.65, 1.35], description: 'Strength of the bevel highlights, sheen and jewel sparkles.' }),
      num('relief', 'Relief & shadow', 0.3, 1.5, 1.0, { group: 'Metal', variant: [0.65, 1.35], description: 'Depth of the cast shadows and the raised, three-dimensional gear relief.' }),
      num('engraving', 'Astrolabe engraving', 0, 1.5, 1.0, { group: 'Astrolabe', variant: [0.55, 1.35], description: 'Brightness of the engraved astrolabe ring, ticks, jewels and golden rule.' }),
      num('glow', 'Gilded glow', 0.4, 1.6, 1.0, { group: 'Astrolabe', variant: [0.75, 1.4], description: 'Warm bloom of the brass and astrolabe.' }),
      num('dust', 'Gold dust', 0, 1, 0.65, { group: 'Astrolabe', variant: [0.25, 1.0], description: 'Drifting golden dust motes and soft bokeh in the workshop light.' }),
      ...colorParams('orrery-brass'),
    ],
  },
  {
    id: 'aetherium',
    name: 'Aetherium',
    type: 'proceduralField',
    category: 'Worlds',
    system: 'Ray-marched 3D gyroscope relic & mirror floor',
    description: 'A true 3D ray-marched relic: a faceted crystal octahedron burns inside four precessing, rippling chrome rings while luminous satellites orbit around them. An orbiting camera reveals a ringed ice giant, and the black mirror floor reflects the whole artifact through liquid ripples. Click to pulse the mirror and flare the crystal.',
    defaultSeed: 92741,
    defaultPaletteId: 'aetherium',
    durationSeconds: 16,
    interactive: true,
    params: [
      num('zoom', 'Artifact scale', 0.75, 1.25, 1.0, { group: 'Camera', variant: [0.86, 1.14], description: 'Optical zoom toward the floating relic.' }),
      sel('orbit', 'Camera orbit', '1', [['0', 'Still'], ['1', 'Orbiting'], ['2', 'Sweeping']], 'Camera', 'Revolutions of the camera around the relic per animation loop.'),
      sel('spin', 'Ring precession', '1', [['0', 'Still'], ['1', 'Turning'], ['2', 'Whirling']], 'Relic', 'Precession speed of the chrome gyroscope rings per loop.'),
      num('core', 'Crystal core', 0.55, 1.45, 1.0, { group: 'Relic', variant: [0.8, 1.3], description: 'Size of the faceted crystal octahedron at the heart of the rings.' }),
      num('rings', 'Ring luminance', 0.3, 1.8, 1.0, { group: 'Relic', variant: [0.65, 1.45], description: 'Glow of the crystal rim, chrome edge light and floor engravings.' }),
      num('polish', 'Chrome polish', 0.3, 1.5, 1.0, { group: 'Relic', variant: [0.65, 1.35], description: 'Reflection strength and sharpness of the chrome rings and crystal.' }),
      num('mirror', 'Floor mirror', 0, 1.25, 1.0, { group: 'World', variant: [0.65, 1.2], description: 'Reflectivity of the rippling black mirror floor.' }),
      num('sky', 'Deep-space sky', 0, 1.2, 0.9, { group: 'World', variant: [0.55, 1.15], description: 'Richness of the nebula, stars, ringed planet and cosmic dust.' }),
      ...colorParams('aetherium'),
    ],
  },
  {
    id: 'infiniteDescent',
    name: 'Infinite Descent',
    type: 'proceduralField',
    category: 'Fractal',
    system: 'Log-polar self-similar Gothic cathedral zoom',
    description: 'An endless fall through a self-similar stained-glass cathedral: pointed arches, leaded jewel panes, rose medallions and fluted columns rush outward forever from a blazing core, never repeating yet looping seamlessly. Click to pulse the singularity.',
    defaultSeed: 40517,
    defaultPaletteId: 'violet-singularity',
    durationSeconds: 16,
    interactive: true,
    params: [
      sel('speed', 'Descent speed', '3', [['1', 'Drift'], ['2', 'Glide'], ['3', 'Plunge'], ['4', 'Abyss']], 'Descent', 'Whole cathedral levels the fall passes through per loop; each level keeps the same architecture at 2.2× scale.'),
      num('bays', 'Cathedral bays', 5, 14, 8, { step: 1, group: 'Descent', variant: [6, 12], variantStep: 1, description: 'Number of stained-glass bays arranged around the vanishing point.' }),
      sel('twist', 'Spiral twist', '1', [['-2', 'Counter twist 2×'], ['-1', 'Counter twist 1×'], ['0', 'Straight nave'], ['1', 'Spiral twist'], ['2', 'Double twist'], ['3', 'Triple twist']], 'Descent', 'How many bays each deeper level rotates around the axis, bending the nave into a spiral.'),
      sel('spin', 'View roll', '1', [['-1', 'Counter roll'], ['0', 'Steady view'], ['1', 'Slow roll'], ['2', 'Barrel roll']], 'Camera', 'Whole turns of the camera around the descent axis per animation loop.'),
      sel('glass', 'Glass colour flow', '1', [['0', 'Fixed'], ['1', 'Flowing'], ['2', 'Prismatic']], 'Glass', 'How many colour cycles sweep through the stained glass per loop.'),
      num('glow', 'Stained-glass glow', 0.4, 1.8, 1.0, { group: 'Light', variant: [0.65, 1.45], description: 'Radiance of the backlit panes, rose windows and golden tracery.' }),
      num('core', 'Singularity blaze', 0.4, 1.8, 1.0, { group: 'Light', variant: [0.65, 1.45], description: 'Size and intensity of the blazing core, halo, anamorphic flare and ghost reflections.' }),
      num('dust', 'Light motes', 0, 1.2, 0.65, { group: 'Light', variant: [0.25, 1.1], description: 'Density and brightness of the streaking light motes falling outward with the camera.' }),
      ...colorParams('violet-singularity'),
    ],
  },
  {
    id: 'stormChaser',
    name: 'Storm Chaser',
    type: 'proceduralField',
    category: 'Worlds',
    system: 'Banked supercell chase & forked lightning',
    description: 'Fly beside a rotating supercell at dusk: the horizon banks and swings as the camera circles, a spiral mesocyclone churns overhead, a swaying funnel snakes down to the plains and a wet highway races toward the debris cloud. Forked lightning strikes on schedule and on click while wind-driven rain sweeps past.',
    defaultSeed: 36847,
    defaultPaletteId: 'tempest-dusk',
    durationSeconds: 14,
    interactive: true,
    params: [
      sel('flight', 'Chase motion', '1', [['0', 'Hover'], ['1', 'Circling'], ['2', 'Turbulent']], 'Camera', 'How strongly the chase plane banks and pans around the storm each loop.'),
      num('clouds', 'Cloud deck', 0.5, 1.4, 1.0, { group: 'Storm', variant: [0.75, 1.3], description: 'Coverage and thickness of the swirling mesocyclone cloud deck.' }),
      num('turbulence', 'Storm turbulence', 0.3, 1.8, 1.0, { group: 'Storm', variant: [0.6, 1.4], description: 'How wildly the cloud field churns, the funnel snakes and the camera shakes.' }),
      num('funnel', 'Funnel size', 0.6, 1.5, 1.0, { group: 'Storm', variant: [0.8, 1.3], description: 'Width of the condensation funnel and its ground debris skirt.' }),
      num('lightning', 'Lightning power', 0.5, 1.8, 1.0, { group: 'Electric', variant: [0.75, 1.5], description: 'Brightness of the forked lightning channels and the flashes they throw through the clouds and rain.' }),
      num('glow', 'Sunset glow', 0.4, 1.6, 1.0, { group: 'Atmosphere', variant: [0.65, 1.4], description: 'Warmth and strength of the sunset afterglow along the horizon and cloud rims.' }),
      num('rain', 'Rainfall', 0, 1.5, 1.0, { group: 'Atmosphere', variant: [0.45, 1.35], description: 'Density of the wind-driven rain streaking across the view.' }),
      ...colorParams('tempest-dusk'),
    ],
  },
  {
    id: 'murmuration',
    name: 'Murmuration',
    type: 'proceduralField',
    category: 'Particles',
    system: 'Streaming starling river & wing field',
    description: 'A twilight murmuration pouring across the sky like a living river: thousands of golden wings stream through a serpentine ribbon that bends, forks and sweeps past a low sun over a marsh. Switch to Double tide or Rising wing for other collective shapes; the pointer parts the flock like wind and clicks blow it outward.',
    defaultSeed: 72931,
    defaultPaletteId: 'starlight-amber',
    durationSeconds: 16,
    interactive: true,
    params: [
      sel('motion', 'Wing stream', '1', [['1', 'Gliding'], ['2', 'Sweeping'], ['3', 'Rushing']], 'Motion', 'How many full lengths of its sky river the flock streams across per loop (1–3).'),
      sel('form', 'Flock form', '1', [['1', 'Serpent river'], ['2', 'Double tide'], ['3', 'Rising wing']], 'Flock', 'The collective shape carried by the streaming wings: one great S-curved river with a forked lobe, two braided crossing rivers, or a tall wing-shaped plume.'),
      num('flock', 'Flock density', 0.4, 1.5, 1.0, { group: 'Flock', variant: [0.7, 1.3], description: 'How many birds fill the flowing shapes.' }),
      num('twist', 'Serpentine bend', 0.4, 1.6, 1.0, { group: 'Flock', variant: [0.65, 1.35], description: 'How deeply the river of wings snakes and folds across the sky.' }),
      num('size', 'Bird size', 0.6, 1.5, 1.0, { group: 'Flock', variant: [0.8, 1.3], description: 'Size of the individual streaks and gull-wing silhouettes.' }),
      num('glow', 'Sunset glow', 0.3, 1.6, 1.0, { group: 'Twilight', variant: [0.65, 1.4], description: 'Warmth of the low sun, afterglow, cloud rims and marsh reflections.' }),
      num('sparkle', 'Wing glints', 0, 1.2, 0.8, { group: 'Twilight', variant: [0.35, 1.1], description: 'Glints that flash off the birds as they bank and catch the light.' }),
      num('haze', 'Twilight haze', 0.2, 1.4, 0.9, { group: 'Twilight', variant: [0.45, 1.25], description: 'Strengths of the streamed clouds and soft luminous mist inside the flock.' }),
      ...colorParams('starlight-amber'),
    ],
  },
  {
    id: 'stellarMaelstrom',
    name: 'Stellar Maelstrom',
    type: 'particleField',
    category: 'Particles',
    system: '3D GPU particle flythrough',
    description: 'A true 3D GPU particle flythrough with two camera flights. Flythrough glides the camera along a closed 3D knot that laps a glowing vortex, banking and barrel-rolling through a river of comet particles, five spiral dust arms and a halo of deep stars, with camera-relative trails, head flares and a nebula backdrop that tracks the vortex core. Simple swirl keeps the calmer orbiting view of the braided tunnel. Pointer steers the flight; click pulses the swarm.',
    defaultSeed: 83921,
    defaultPaletteId: 'comet-aurora',
    durationSeconds: 14,
    interactive: true,
    params: [
      sel('flight', 'Camera flight', '1', [['1', 'Flythrough 3D'], ['0', 'Simple swirl']], 'Flight', 'Flythrough flies the camera along a closed 3D loop through the particle river, spiral arms and deep dust; Simple swirl orbits the vortex from one spot.'),
      sel('speed', 'Warp speed', '2', [['1', 'Drift'], ['2', 'Rush'], ['3', 'Surge'], ['4', 'Overdrive']], 'Flight', 'Whole depth cycles per loop in Simple swirl; whole laps around the vortex per loop in Flythrough (1–4).'),
      sel('roll', 'Camera roll', '1', [['-2', 'Counter roll 2×'], ['-1', 'Counter roll'], ['0', 'Held'], ['1', 'Barrel roll'], ['2', 'Double barrel roll']], 'Flight', 'Whole camera rolls around the flight axis per loop; negative values counter-roll.'),
      num('swirl', 'Vortex twist', 0.3, 2.0, 1.0, { group: 'Swarm', variant: [0.65, 1.45], description: 'How tightly the dust arms twist around the vortex axis and how quickly the spiral arms wind.' }),
      num('spread', 'Swarm width', 0.6, 1.4, 1.0, { group: 'Swarm', variant: [0.8, 1.25], description: 'Radial spread of the comet tube, five spiral arms and outer stars.' }),
      num('trail', 'Comet trails', 0.2, 1.5, 0.85, { group: 'Swarm', variant: [0.55, 1.3], description: 'Length of the camera-relative light trails behind every particle.' }),
      num('size', 'Particle size', 0.5, 1.6, 1.0, { group: 'Look', variant: [0.75, 1.35], description: 'Perspective-scaled size of heads, flares and ribbon trails.' }),
      num('density', 'Particle density', 0.25, 1.0, 0.9, { group: 'Look', variant: [0.55, 1.0], description: 'Fraction of the available GPU particles that are active.' }),
      num('haze', 'Nebula glow', 0.2, 1.5, 0.9, { group: 'Look', variant: [0.55, 1.3], description: 'Brightness of the spiralling nebula, vortex heart and background star dust.' }),
      ...colorParams('comet-aurora'),
    ],
  },
  {
    id: 'snowfall',
    name: 'Snowfall',
    type: 'particleField',
    category: 'Particles',
    system: '3D GPU snowfall',
    description: 'A true 3D GPU snowstorm drifting over a polar night. Thousands of world-space snowflakes stream toward the camera, curling in wind gusts and tumbling into six-armed crystals and soft near-lens bokeh. Behind them an aurora sweeps over a haloed moon, snowy mountain ridges, a pine forest and warm distant cabin lights. Pointer stirs the snowfall; click puffs it outward.',
    defaultSeed: 61247,
    defaultPaletteId: 'polar-dusk',
    durationSeconds: 14,
    interactive: true,
    params: [
      sel('wind', 'Wind', '2', [['1', 'Calm'], ['2', 'Breeze'], ['3', 'Gusts'], ['4', 'Blizzard']], 'Weather', 'Whole falls and toward-camera streams per loop, plus stronger wind gusts (1–4).'),
      num('glide', 'Camera glide', 0, 1.5, 1.0, { group: 'Weather', variant: [0.4, 1.35], description: 'How far the camera drifts and sways through the snow; 0 holds a fixed frame.' }),
      num('drift', 'Wind swirl', 0, 2, 1.0, { group: 'Snow', variant: [0.5, 1.6], description: 'Lateral gust curl, flake flutter and aurora sway.' }),
      num('size', 'Flake size', 0.5, 1.6, 1.0, { group: 'Snow', variant: [0.8, 1.3], description: 'Perspective-scaled size of snowflake crystals and bokeh discs.' }),
      num('density', 'Snow density', 0.25, 1.0, 0.9, { group: 'Snow', variant: [0.5, 1.0], description: 'Fraction of the available GPU snowflakes that are active.' }),
      num('glints', 'Snow glints', 0, 1.5, 0.7, { group: 'Look', variant: [0.3, 1.2], description: 'Twinkle, sparkle and four-point glints on the falling flakes.' }),
      num('haze', 'Aurora haze', 0.2, 1.5, 0.9, { group: 'Look', variant: [0.55, 1.3], description: 'Brightness of the aurora curtains, moon halo, snowy ridges, pines and cabin lights.' }),
      ...colorParams('polar-dusk'),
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

export const PRESET_CATEGORIES = ['All', 'Flow', 'Fluid', 'Geometry', 'Particles', 'Organic', 'Patterns', 'Cosmic', 'Light', 'Fractal', 'Worlds'] as const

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
    case 'gargantua':
      return GARGANTUA_SHADER
    case 'voltaicTempest':
      return VOLTAIC_TEMPEST_SHADER
    case 'prismCathedral':
      return PRISM_CATHEDRAL_SHADER
    case 'hyperspace':
      return HYPERSPACE_SHADER
    case 'infiniteBloom':
      return INFINITE_BLOOM_SHADER
    case 'fireworkFinale':
      return FIREWORK_FINALE_SHADER
    case 'sunforge':
      return SUNFORGE_SHADER
    case 'neonRain':
      return NEON_RAIN_SHADER
    case 'abyssalDrift':
      return ABYSSAL_DRIFT_SHADER
    case 'clockworkCosmos':
      return CLOCKWORK_COSMOS_SHADER
    case 'aetherium':
      return AETHERIUM_SHADER
    case 'infiniteDescent':
      return INFINITE_DESCENT_SHADER
    case 'stormChaser':
      return STORM_CHASER_SHADER
    case 'murmuration':
      return MURMURATION_SHADER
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
